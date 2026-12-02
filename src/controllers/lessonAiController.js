const mongoose = require('mongoose')
const Lesson = require('../models/Lesson')
const Course = require('../models/Course')
const LessonAiUsage = require('../models/LessonAiUsage')
const asyncHandler = require('../utils/asyncHandler')
const { gradeSentences, isAiConfigured } = require('../lib/aiGrader')

/** Số lần AI chấm tối đa mỗi học viên mỗi ngày (giờ Việt Nam). */
const DAILY_LIMIT = () => Number(process.env.LESSON_AI_DAILY_LIMIT) || 60
const vnDay = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10)

function fail(res, status, message, code) {
    res.status(status)
    const err = new Error(message)
    if (code) err.appCode = code
    return err
}

/** Giữ một lượt chấm trong hạn mức ngày; hết lượt -> false. */
async function takeQuota(studentId) {
    try {
        await LessonAiUsage.findOneAndUpdate(
            { student: studentId, day: vnDay(), count: { $lt: DAILY_LIMIT() } },
            { $inc: { count: 1 } },
            { upsert: true }
        )
        return true
    } catch (err) {
        // Đã có bản ghi hôm nay và count >= hạn mức -> upsert đụng khoá duy nhất.
        if (err.code === 11000) return false
        throw err
    }
}

const giveBack = (studentId) => LessonAiUsage.updateOne({ student: studentId, day: vnDay(), count: { $gt: 0 } }, { $inc: { count: -1 } })

/**
 * POST /api/lesson-attempts/grade-sentence { lessonId, videoIndex, index, answer }
 *
 * AI chấm MỘT câu dạng "Đặt câu với từ cho sẵn + hình" của bài học. Từ cho
 * sẵn, hình, câu mẫu lấy từ bài học trong cơ sở dữ liệu — KHÔNG nhận từ trình
 * duyệt, để không ai mượn đường này gửi nội dung tuỳ ý sang AI.
 * Trả { verdict: dat|gan_dat|chua_dat, comment, corrected }.
 */
const gradeLessonSentence = asyncHandler(async function gradeLessonSentence(req, res) {
    const { lessonId, videoIndex, index } = req.body || {}
    const answer = String(req.body?.answer ?? '').trim().slice(0, 300)
    if (!mongoose.Types.ObjectId.isValid(lessonId)) throw fail(res, 400, 'Thiếu bài học.')
    if (!answer) throw fail(res, 400, 'Bạn chưa viết câu.')

    const lesson = await Lesson.findOne({ _id: lessonId, status: 'published' }).select('courseId videos').lean()
    const course = lesson && (await Course.findOne({ _id: lesson.courseId, status: { $in: Course.OPEN_STATUSES } }).select('_id').lean())
    const item = course && lesson.videos?.[Number(videoIndex)]?.exercises?.makeSentence?.[Number(index)]
    if (!item) throw fail(res, 404, 'Không tìm thấy câu hỏi này.')

    if (!isAiConfigured()) throw fail(res, 503, 'Máy chủ chưa bật AI chấm — bạn so với câu mẫu nhé.', 'AI_UNAVAILABLE')
    if (!(await takeQuota(req.student._id))) {
        throw fail(res, 429, 'Hôm nay bạn đã dùng hết lượt AI chấm. Bạn so với câu mẫu, hoặc quay lại vào ngày mai nhé.', 'AI_LIMITED')
    }

    const sample = [item.sample, item.samplePinyin, item.sampleVi].filter(Boolean).join('\n')
    try {
        const graded = await gradeSentences([{ id: 'q1', word: item.word, image: item.image, sample, answer }])
        const g = graded.items.q1
        res.json({ verdict: g.verdict, comment: g.comment, corrected: g.corrected })
    } catch (err) {
        // Lỗi phía AI không phải lỗi của học viên -> trả lại lượt đã giữ.
        await giveBack(req.student._id)
        throw fail(res, 502, 'Chưa chấm được (lỗi kết nối tới AI). Bạn bấm chấm lại sau ít phút nhé.', 'AI_ERROR')
    }
})

module.exports = { gradeLessonSentence }
