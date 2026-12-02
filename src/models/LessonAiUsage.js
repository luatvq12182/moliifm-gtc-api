const mongoose = require('mongoose')

/**
 * Số lần học viên nhờ AI chấm câu "Đặt câu" trong bài học (Luyện nghe nói qua
 * video AI) theo từng ngày (giờ Việt Nam). Chặn một người bấm chấm liên tục
 * làm tốn tiền gọi AI — xem LESSON_AI_DAILY_LIMIT.
 */
const lessonAiUsageSchema = new mongoose.Schema(
    {
        student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
        day: { type: String, required: true }, // "2026-11-30"
        count: { type: Number, default: 0 },
    },
    { timestamps: true }
)

lessonAiUsageSchema.index({ student: 1, day: 1 }, { unique: true })

module.exports = mongoose.model('LessonAiUsage', lessonAiUsageSchema)
