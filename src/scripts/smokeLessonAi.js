/**
 * Kiểm tra nhanh dạng bài mới của bài học (Luyện nghe nói qua video AI):
 * điền từ, viết chữ Hán theo pinyin, đặt câu + hình (AI chấm).
 *
 *   npm run smoke:lesson-ai
 *
 * Chạy trên DB trong .env, chỉ tạo và xoá dữ liệu có tiền tố "smoke-lai-".
 * AI là máy chủ giả chạy tại chỗ — không gọi Anthropic thật.
 */
require('dotenv').config()
const http = require('http')
const mongoose = require('mongoose')
const jwt = require('jsonwebtoken')

const app = require('../app')
const connectDB = require('../config/db')
const Admin = require('../models/Admin')
const Student = require('../models/Student')
const Curriculum = require('../models/Curriculum')
const Course = require('../models/Course')
const Lesson = require('../models/Lesson')
const LessonAiUsage = require('../models/LessonAiUsage')
const { cleanAnswers } = require('../lib/lessonProgress')

const SLUG = 'smoke-lai-'
const PHONE = '0900000081'
const DEVICE = { deviceId: 'smoke-lai-device', deviceType: 'desktop' }

let server
let base
let pass = 0
let fail = 0

function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected)
    ok ? pass++ : fail++
    console.log(`  ${ok ? '✓' : '✗ LỆCH'}  ${label}`)
    if (!ok) console.log(`           nhận: ${JSON.stringify(actual)}\n           mong: ${JSON.stringify(expected)}`)
}

async function api(method, p, { body, token } = {}) {
    const res = await fetch(base + '/api' + p, {
        method,
        headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    })
    return { status: res.status, body: await res.json().catch(() => null) }
}

async function cleanup() {
    const curs = await Curriculum.find({ slug: new RegExp('^' + SLUG) }).select('_id')
    const courses = await Course.find({ curriculumId: { $in: curs.map((c) => c._id) } }).select('_id')
    await Lesson.deleteMany({ courseId: { $in: courses.map((c) => c._id) } })
    await Course.deleteMany({ _id: { $in: courses.map((c) => c._id) } })
    await Curriculum.deleteMany({ _id: { $in: curs.map((c) => c._id) } })
    const st = await Student.findOne({ phone: PHONE }).select('_id')
    if (st) await LessonAiUsage.deleteMany({ student: st._id })
    await Student.deleteMany({ phone: PHONE })
}

const VIDEO = {
    title: 'Video 1',
    type: 'upload',
    videoUrl: '/uploads/videos/khong-co.mp4',
    dialogue: [{ speaker: '李月', hanzi: '你好。', pinyin: 'Nǐ hǎo.', vi: 'Xin chào.', startTime: 0, endTime: 1 }],
    exercises: {
        fillBlank: [{ sentence: '周末陈德和丽丽____去喝咖啡。', options: ['好', '打算', '一点儿也不'], answers: ['打算'], pinyin: 'Zhōumò…' }],
        pinyinWrite: [{ sentence: '我上楼给你____把____。', blankPinyin: ['ná', 'sǎn'], answers: ['拿', '伞'], pinyin: 'Wǒ shàng lóu…' }],
        makeSentence: [{ word: '一直', image: '', sample: '你怎么一直看电视呢？', samplePinyin: 'Nǐ zěnme yìzhí kàn diànshì ne?', sampleVi: 'Sao con cứ xem tivi mãi thế?' }],
    },
}

async function main() {
    await connectDB()
    server = http.createServer(app)
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    base = `http://127.0.0.1:${server.address().port}`
    await cleanup()

    const admin = await Admin.findOne()
    if (!admin) throw new Error('Chưa có tài khoản admin nào trong DB — chạy `npm run seed:admin` trước.')
    const A = jwt.sign({ id: admin._id }, process.env.JWT_SECRET, { expiresIn: '10m' })

    console.log('\nLƯU BÀI CÓ DẠNG BÀI MỚI')
    const cur = await Curriculum.create({ name: 'Smoke LAI', slug: SLUG + 'gt', status: 'published' })
    const course = await Course.create({ curriculumId: cur._id, name: 'Smoke HSK 3', slug: SLUG + 'hsk3', status: 'published' })
    let r = await api('POST', '/admin/lessons', { token: A, body: { courseId: course._id, title: 'Bài 1', slug: 'bai-1', status: 'draft', videos: [VIDEO] } })
    check('tạo bài -> 201', r.status, 201)
    const lessonId = r.body._id
    r = await api('GET', `/admin/lessons/${lessonId}`, { token: A })
    const ex = r.body.videos[0].exercises
    check('lưu đủ 3 dạng mới, đúng trường',
        [ex.fillBlank[0].answers, ex.fillBlank[0].options.length, ex.pinyinWrite[0].blankPinyin, ex.pinyinWrite[0].answers, ex.makeSentence[0].word, ex.makeSentence[0].samplePinyin],
        [['打算'], 3, ['ná', 'sǎn'], ['拿', '伞'], '一直', 'Nǐ zěnme yìzhí kàn diànshì ne?'])

    console.log('\nAI CHẤM ĐẶT CÂU')
    await Student.create({ name: 'Smoke LAI', phone: PHONE, password: PHONE })
    const tok = (await api('POST', '/auth/student/login', { body: { phone: PHONE, password: PHONE, ...DEVICE } })).body.token
    const body = (extra = {}) => ({ lessonId, videoIndex: 0, index: 0, answer: '我一直学习汉语。', ...extra })

    r = await api('POST', '/lesson-attempts/grade-sentence', { body: body() })
    check('không đăng nhập -> 401', r.status, 401)
    r = await api('POST', '/lesson-attempts/grade-sentence', { token: tok, body: body() })
    check('bài còn nháp -> 404', r.status, 404)
    await Lesson.updateOne({ _id: lessonId }, { status: 'published' })
    r = await api('POST', '/lesson-attempts/grade-sentence', { token: tok, body: body({ index: 5 }) })
    check('câu không tồn tại -> 404', r.status, 404)
    r = await api('POST', '/lesson-attempts/grade-sentence', { token: tok, body: body({ answer: '   ' }) })
    check('chưa viết -> 400', r.status, 400)

    let aiMode = 'ok'
    let aiReq = null
    const ai = http.createServer((q, s) => {
        let raw = ''
        q.on('data', (c) => (raw += c))
        q.on('end', () => {
            aiReq = JSON.parse(raw || '{}')
            if (aiMode === 'down') {
                s.writeHead(529, { 'Content-Type': 'application/json' })
                return s.end(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }))
            }
            s.writeHead(200, { 'Content-Type': 'application/json' })
            s.end(JSON.stringify({
                model: 'claude-test',
                content: [{ type: 'tool_use', name: 'ket_qua_cham', input: { items: [{ id: 'q1', verdict: 'dat', comment: 'Câu đúng, tự nhiên.', corrected: '我一直学习汉语。' }] } }],
            }))
        })
    })
    await new Promise((ok) => ai.listen(0, '127.0.0.1', ok))
    const savedKey = process.env.ANTHROPIC_API_KEY
    const savedBase = process.env.ANTHROPIC_BASE_URL
    try {
        delete process.env.ANTHROPIC_API_KEY
        r = await api('POST', '/lesson-attempts/grade-sentence', { token: tok, body: body() })
        check('chưa cài khoá AI -> 503 AI_UNAVAILABLE', [r.status, r.body.code], [503, 'AI_UNAVAILABLE'])

        process.env.ANTHROPIC_API_KEY = 'test-key'
        process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`
        r = await api('POST', '/lesson-attempts/grade-sentence', { token: tok, body: body() })
        check('chấm được -> đạt, có nhận xét + câu sửa', [r.status, r.body.verdict, r.body.comment, r.body.corrected], [200, 'dat', 'Câu đúng, tự nhiên.', '我一直学习汉语。'])
        const sent = JSON.stringify(aiReq)
        check('gửi AI: từ cho sẵn, câu mẫu (kèm pinyin, nghĩa), câu học viên — KHÔNG tên / SĐT',
            [sent.includes('Từ cho sẵn: 一直'), sent.includes('你怎么一直看电视呢？'), sent.includes('Sao con cứ xem tivi'), sent.includes('<<<我一直学习汉语。>>>'), sent.includes('Smoke'), sent.includes(PHONE)],
            [true, true, true, true, false, false])

        const st = await Student.findOne({ phone: PHONE }).select('_id')
        const used = async () => (await LessonAiUsage.findOne({ student: st._id }).lean())?.count
        aiMode = 'down'
        r = await api('POST', '/lesson-attempts/grade-sentence', { token: tok, body: body() })
        check('AI lỗi -> 502 AI_ERROR, KHÔNG trừ lượt', [r.status, r.body.code, await used()], [502, 'AI_ERROR', 1])
        aiMode = 'ok'

        process.env.LESSON_AI_DAILY_LIMIT = '2'
        r = await api('POST', '/lesson-attempts/grade-sentence', { token: tok, body: body() })
        check('lượt thứ 2 trong hạn mức 2 -> 200', [r.status, await used()], [200, 2])
        r = await api('POST', '/lesson-attempts/grade-sentence', { token: tok, body: body() })
        check('quá hạn mức ngày -> 429 AI_LIMITED', [r.status, r.body.code, await used()], [429, 'AI_LIMITED', 2])
    } finally {
        delete process.env.LESSON_AI_DAILY_LIMIT
        if (savedKey === undefined) delete process.env.ANTHROPIC_API_KEY
        else process.env.ANTHROPIC_API_KEY = savedKey
        if (savedBase === undefined) delete process.env.ANTHROPIC_BASE_URL
        else process.env.ANTHROPIC_BASE_URL = savedBase
        ai.close()
    }

    console.log('\nLỊCH SỬ HỌC GIỮ NHẬN XÉT AI')
    check('cleanAnswers giữ trường note', cleanAnswers([{ correct: true, type: 'Đặt câu', note: 'Đạt — Câu đúng.', hack: 1 }])[0].note, 'Đạt — Câu đúng.')
}

main()
    .then(async () => {
        await cleanup()
        console.log(`\n${pass} đúng, ${fail} lệch`)
    })
    .catch(async (err) => {
        console.error('\nLỖI:', err)
        fail++
        try {
            await cleanup()
        } catch (e) {
            console.error('Dọn không xong:', e.message)
        }
    })
    .finally(async () => {
        server?.close()
        await mongoose.disconnect()
        process.exit(fail ? 1 : 0)
    })
