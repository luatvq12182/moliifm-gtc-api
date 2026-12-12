const mongoose = require('mongoose')

const exampleSchema = new mongoose.Schema({ hanzi: String, pinyin: String, vi: String }, { _id: false })

const dialogueLineSchema = new mongoose.Schema(
    {
        speaker: { type: String, default: '' },
        hanzi: { type: String, required: true },
        pinyin: { type: String, default: '' },
        vi: { type: String, default: '' },
        startTime: { type: Number, default: 0 },
        endTime: { type: Number, default: 0 },
    },
    { _id: false }
)

const vocabularyItemSchema = new mongoose.Schema(
    {
        hanzi: { type: String, required: true },
        pinyin: { type: String, default: '' },
        pos: { type: String, default: '' },
        meaning: { type: String, default: '' },
        // GIỮ LẠI để tương thích ngược: các bài đã seed trước đây dùng "example"
        // (một ví dụ duy nhất). Không xóa để dữ liệu cũ vẫn hiển thị bình thường.
        example: { type: exampleSchema, default: () => ({}) },
        // MỚI: cho phép một từ có NHIỀU ví dụ. Bài mới nên ghi vào đây.
        // Frontend đọc: nếu "examples" có phần tử thì dùng nó, ngược lại fallback
        // về "example" cũ. Mặc định mảng rỗng nên bài cũ không bị ảnh hưởng.
        examples: { type: [exampleSchema], default: [] },
    },
    { _id: false }
)

const mcOptionSchema = new mongoose.Schema({ hanzi: String, pinyin: String }, { _id: false })

const multipleChoiceQuestionSchema = new mongoose.Schema(
    {
        question: { type: String, required: true },
        pinyin: { type: String, default: '' },
        options: { type: [mcOptionSchema], default: [] },
        correctIndex: { type: Number, required: true },
    },
    { _id: false }
)

const trueFalseQuestionSchema = new mongoose.Schema(
    {
        statement: { type: String, required: true },
        pinyin: { type: String, default: '' },
        correct: { type: Boolean, required: true },
        // Khi đáp án là "Sai": câu sửa cho đúng (chữ Hán) + phiên âm.
        // Chỉ dùng khi correct === false. Bài cũ không có -> mặc định rỗng,
        // giao diện tự ẩn phần sửa nếu trống.
        correction: { type: String, default: '' },
        correctionPinyin: { type: String, default: '' },
    },
    { _id: false }
)

const sentenceOrderWordSchema = new mongoose.Schema({ hanzi: String, pinyin: String }, { _id: false })

const sentenceOrderQuestionSchema = new mongoose.Schema(
    {
        words: { type: [sentenceOrderWordSchema], required: true },
        correctSentence: { type: String, required: true },
        // Các cách sắp xếp khác cũng đúng (vd. đảo trạng ngữ thời gian lên đầu câu).
        altSentences: { type: [String], default: [] },
    },
    { _id: false }
)

const shortAnswerQuestionSchema = new mongoose.Schema(
    {
        question: { type: String, required: true },
        pinyin: { type: String, default: '' },
        acceptedAnswers: { type: [String], required: true },
    },
    { _id: false }
)

// ----- DẠNG BÀI MỚI (khoá HSK 3 trở đi — theo file docx "Bài tập luyện tập") -----

/**
 * Điền từ thích hợp vào chỗ trống. `sentence` có chỗ trống viết "____";
 * `options` là ô từ cho sẵn (A, B, C…); `answers` là đáp án theo thứ tự chỗ
 * trống; `pinyin` là phiên âm cả câu đã điền — hiện sau khi học viên kiểm tra.
 */
const fillBlankQuestionSchema = new mongoose.Schema(
    {
        sentence: { type: String, required: true },
        options: { type: [String], default: [] },
        answers: { type: [String], default: [] },
        pinyin: { type: String, default: '' },
    },
    { _id: false }
)

/**
 * Viết chữ Hán dựa vào phiên âm. `blankPinyin[i]` hiện trên chỗ trống thứ i,
 * học viên gõ chữ Hán; `answers[i]` là chữ đúng ("有的/有些" = nhận cả hai).
 */
const pinyinWriteQuestionSchema = new mongoose.Schema(
    {
        sentence: { type: String, required: true },
        blankPinyin: { type: [String], default: [] },
        answers: { type: [String], default: [] },
        pinyin: { type: String, default: '' },
    },
    { _id: false }
)

/**
 * Đặt câu với từ / cấu trúc cho sẵn + hình. AI chấm (lib/aiGrader.js) qua
 * POST /api/lesson-attempts/grade-sentence; câu mẫu chỉ để tham khảo.
 */
const makeSentenceQuestionSchema = new mongoose.Schema(
    {
        word: { type: String, required: true },
        image: { type: String, default: '' },
        sample: { type: String, default: '' },
        samplePinyin: { type: String, default: '' },
        sampleVi: { type: String, default: '' },
    },
    { _id: false }
)

const videoSchema = new mongoose.Schema(
    {
        title: { type: String, trim: true, default: '' },
        description: { type: String, trim: true, default: '' },
        // "upload" -> dùng videoUrl (đường dẫn file tự host)
        // "youtube" -> dùng youtubeId (chỉ 11 ký tự ID, không lưu URL đầy đủ)
        type: { type: String, enum: ['upload', 'youtube'], default: 'upload' },
        videoUrl: { type: String, trim: true, default: '' },
        youtubeId: { type: String, trim: true, default: '' },
        order: { type: Number, default: 0 },
        dialogue: { type: [dialogueLineSchema], default: [] },

        // NỘI DUNG RIÊNG CỦA VIDEO NÀY.
        //
        // Khách hàng soạn MỘT file docx cho MỖI video — lời thoại, từ vựng, câu
        // hỏi đều thuộc về đúng video đó. Học viên xem video nào thì chỉ thấy
        // nội dung của video ấy.
        //
        // VÌ SAO LỒNG VÀO VIDEO chứ không gắn nhãn videoIndex cho từng mục ở
        // cấp bài học: gắn nhãn thì lúc giảng viên xoá hoặc đảo thứ tự video,
        // mọi nhãn lệch đi một nấc và từ vựng của video 2 im lặng nhảy sang
        // video 1. Lồng vào thì xoá video là nội dung đi theo, không thể lệch.
        vocabulary: { type: [vocabularyItemSchema], default: [] },
        exercises: {
            multipleChoice: { type: [multipleChoiceQuestionSchema], default: [] },
            trueFalse: { type: [trueFalseQuestionSchema], default: [] },
            sentenceOrder: { type: [sentenceOrderQuestionSchema], default: [] },
            shortAnswer: { type: [shortAnswerQuestionSchema], default: [] },
            fillBlank: { type: [fillBlankQuestionSchema], default: [] },
            pinyinWrite: { type: [pinyinWriteQuestionSchema], default: [] },
            makeSentence: { type: [makeSentenceQuestionSchema], default: [] },
        },
    },
    { _id: false }
)

const lessonSchema = new mongoose.Schema(
    {
        courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
        title: { type: String, required: true, trim: true },
        slug: { type: String, required: true, lowercase: true, trim: true },
        description: { type: String, trim: true, default: '' },
        order: { type: Number, default: 0 },
        status: { type: String, enum: ['draft', 'published'], default: 'draft' },

        videos: { type: [videoSchema], default: [] },

        // ----- CƠ CHẾ LÙI, KHÔNG SOẠN MỚI VÀO ĐÂY NỮA -----
        // Hai trường dưới đây là chỗ ở CŨ của từ vựng và bài tập, hồi nội dung
        // còn dùng chung cho cả bài. Nay nội dung thuộc về từng video (xem
        // videoSchema ở trên).
        //
        // Giữ lại để bài đã xuất bản không vỡ khi chưa chạy script chuyển đổi:
        // video nào chưa có nội dung riêng thì giao diện lấy tạm ở đây. Chạy
        // `npm run migrate:video-content` để dời hẳn vào video.
        //
        // Cùng cách xử lý như cặp `example`/`examples` của từ vựng — dữ liệu cũ
        // vẫn đọc được, dữ liệu mới ghi vào chỗ mới.
        vocabulary: { type: [vocabularyItemSchema], default: [] },

        exercises: {
            multipleChoice: { type: [multipleChoiceQuestionSchema], default: [] },
            trueFalse: { type: [trueFalseQuestionSchema], default: [] },
            sentenceOrder: { type: [sentenceOrderQuestionSchema], default: [] },
            shortAnswer: { type: [shortAnswerQuestionSchema], default: [] },
        },
    },
    { timestamps: true }
)

lessonSchema.index({ courseId: 1, slug: 1 }, { unique: true })

module.exports = mongoose.model('Lesson', lessonSchema)