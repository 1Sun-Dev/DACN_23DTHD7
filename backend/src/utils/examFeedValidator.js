const crypto = require('crypto');
const schema = require('../schemas/examFeedSchema.json');
const { sanitizePassageHtml, isSafeHttpUrl } = require('./htmlSanitizer');

const RULES = schema['x-business-rules'];
const VALID_PARTS = new Set(schema.definitions.toeicPart.enum);
const VALID_EXAM_TYPES = new Set(schema.properties.exam_type.enum);
const VALID_CEFR = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const LISTENING_PARTS = new Set(RULES.listening_parts_need_audio);
const GROUPED_PARTS = new Set(RULES.grouped_parts);
const EMPTY_OPTION_TEXT_PARTS = new Set(RULES.parts_allowing_empty_option_text);
const THREE_OPTION_PARTS = new Set(RULES.three_option_parts);
// Part có đề bài in trên giấy -> bắt buộc question_text
const QUESTION_TEXT_REQUIRED_PARTS = new Set(['Part3', 'Part4', 'Part5', 'Part7', 'General']);
const MIN_VALID_RATIO = RULES.min_valid_ratio;

const cleanLine = (value) =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).replace(/\s+/g, ' ').trim()
    : '';

const cleanMultiline = (value) =>
  typeof value === 'string'
    ? value
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : '';

const optionalUrl = (value, baseUrl) => (value ? isSafeHttpUrl(value, baseUrl) : null);

/**
 * Định dạng cũ { questions: [...] } -> mỗi câu là một group riêng.
 */
const toGroups = (feed) => {
  if (Array.isArray(feed.groups)) return feed.groups;
  if (Array.isArray(feed.questions)) {
    return feed.questions.map((q) => ({
      toeic_part: q?.toeic_part || 'Part5',
      questions: [q]
    }));
  }
  return null;
};

/**
 * Kiểm định & chuẩn hóa 1 câu hỏi trong group. Trả về { question } hoặc { errors }.
 */
const validateQuestion = (rawQ, group, exam) => {
  const errors = [];
  const part = group.toeic_part;

  if (!rawQ || typeof rawQ !== 'object' || Array.isArray(rawQ)) {
    return { errors: ['Câu hỏi không phải Object'] };
  }

  // Số câu
  let questionNumber = null;
  if (rawQ.question_number !== undefined && rawQ.question_number !== null && rawQ.question_number !== '') {
    const n = Number(rawQ.question_number);
    if (!Number.isInteger(n) || n < 1 || n > 200) {
      errors.push(`question_number không hợp lệ (${rawQ.question_number})`);
    } else {
      questionNumber = n;
    }
  }

  // Phương án
  const expectedKeys = THREE_OPTION_PARTS.has(part) ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
  const options = {};
  const rawOptions = rawQ.options;
  if (!rawOptions || typeof rawOptions !== 'object' || Array.isArray(rawOptions)) {
    errors.push('options phải là Object {A, B, C[, D]}');
  } else {
    for (const key of expectedKeys) {
      if (!(key in rawOptions)) {
        errors.push(`Thiếu phương án ${key}`);
        continue;
      }
      const text = cleanLine(rawOptions[key]);
      if (!text && !EMPTY_OPTION_TEXT_PARTS.has(part)) {
        errors.push(`Phương án ${key} rỗng`);
      }
      options[key] = text;
    }

    const extraKeys = Object.keys(rawOptions).filter(
      (k) => !expectedKeys.includes(k) && cleanLine(rawOptions[k])
    );
    if (extraKeys.length > 0) {
      errors.push(`${part} chỉ có ${expectedKeys.length} phương án, thừa: ${extraKeys.join(', ')}`);
    }

    const nonEmpty = Object.values(options).filter(Boolean).map((t) => t.toLowerCase());
    if (new Set(nonEmpty).size < nonEmpty.length) {
      errors.push('Các phương án bị trùng nội dung');
    }
  }

  // Đáp án đúng
  const correctAnswer = cleanLine(rawQ.correct_answer).toUpperCase();
  if (!expectedKeys.includes(correctAnswer)) {
    errors.push(`correct_answer "${correctAnswer || 'trống'}" không thuộc ${expectedKeys.join('/')}`);
  }

  // Đề bài
  const questionText = cleanMultiline(rawQ.question_text);
  if (QUESTION_TEXT_REQUIRED_PARTS.has(part) && !questionText) {
    errors.push(`${part} bắt buộc có question_text`);
  }

  // Nội dung dùng chung
  if (GROUPED_PARTS.has(part) && !group.passage_html && !group.audio_url && group.image_urls.length === 0) {
    errors.push(`${part} phải thuộc nhóm có đoạn văn, audio hoặc ảnh`);
  }

  const audioUrl = optionalUrl(rawQ.audio_url, exam.source_url);
  const imageUrl = optionalUrl(rawQ.image_url, exam.source_url);
  if (LISTENING_PARTS.has(part) && !audioUrl && !group.audio_url && !exam.audio_url) {
    errors.push(`${part} (Listening) thiếu audio`);
  }

  if (errors.length > 0) return { errors, questionNumber };

  const cefr = cleanLine(rawQ.cefr_level).toUpperCase();

  return {
    questionNumber,
    question: {
      question_number: questionNumber,
      toeic_part: part,
      question_text: questionText,
      options,
      correct_answer: correctAnswer,
      explanation_vi: cleanMultiline(rawQ.explanation_vi) || null,
      topic: cleanLine(rawQ.topic).slice(0, 150) || null,
      cefr_level: VALID_CEFR.has(cefr) ? cefr : null,
      transcript: cleanMultiline(rawQ.transcript) || null,
      audio_url: audioUrl,
      image_url: imageUrl
    }
  };
};

/**
 * Kiểm định & chuẩn hóa 1 đề thi (ExamFeed).
 * Câu lỗi bị loại (ghi lý do). Đề hợp lệ khi không có lỗi cấp đề và tỉ lệ câu hợp lệ >= 90%.
 *
 * @param {Object} feed
 * @returns {{
 *   valid: boolean,
 *   errors: string[],
 *   exam: Object|null,
 *   dropped: Array<{ ref: string, reasons: string[] }>,
 *   stats: { totalQuestions: number, validQuestions: number, droppedQuestions: number, validRatio: number }
 * }}
 */
const validateExamFeed = (feed) => {
  const errors = [];
  const dropped = [];
  const stats = { totalQuestions: 0, validQuestions: 0, droppedQuestions: 0, validRatio: 0 };

  if (!feed || typeof feed !== 'object' || Array.isArray(feed)) {
    return { valid: false, errors: ['Đề thi phải là một Object'], exam: null, dropped, stats };
  }

  const sourceExamId = cleanLine(feed.source_exam_id);
  if (!sourceExamId || sourceExamId.length > 100) {
    errors.push('source_exam_id bắt buộc và tối đa 100 ký tự');
  }

  const title = cleanLine(feed.title).slice(0, 150);
  if (!title) errors.push('title bắt buộc');

  const examType = VALID_EXAM_TYPES.has(feed.exam_type) ? feed.exam_type : 'mock_toeic';
  const duration = Number(feed.duration_minutes);
  const durationMinutes = Number.isInteger(duration) && duration >= 1 && duration <= 300 ? duration : 120;
  const sourceUrl = optionalUrl(feed.source_url);

  const exam = {
    source: cleanLine(feed.source).slice(0, 50) || null,
    source_exam_id: sourceExamId,
    source_url: sourceUrl,
    title,
    description: cleanMultiline(feed.description) || null,
    exam_type: examType,
    duration_minutes: durationMinutes,
    audio_url: optionalUrl(feed.audio_url, sourceUrl),
    groups: []
  };

  const rawGroups = toGroups(feed);
  if (!rawGroups || rawGroups.length === 0) {
    errors.push('Đề thi phải có ít nhất 1 nhóm câu hỏi (groups) hoặc danh sách questions');
    return { valid: false, errors, exam: null, dropped, stats };
  }

  const seenNumbers = new Set();

  rawGroups.forEach((rawGroup, gIdx) => {
    const groupRef = cleanLine(rawGroup?.ref) || `group#${gIdx + 1}`;
    const rawQuestions = Array.isArray(rawGroup?.questions) ? rawGroup.questions : [];
    stats.totalQuestions += rawQuestions.length;

    const part = cleanLine(rawGroup?.toeic_part);
    if (!VALID_PARTS.has(part)) {
      stats.droppedQuestions += rawQuestions.length;
      dropped.push({ ref: groupRef, reasons: [`toeic_part không hợp lệ (${part || 'trống'})`] });
      return;
    }

    const group = {
      ref: cleanLine(rawGroup.ref).slice(0, 100) || null,
      toeic_part: part,
      passage_html: sanitizePassageHtml(rawGroup.passage_html, { baseUrl: sourceUrl }) || null,
      audio_url: optionalUrl(rawGroup.audio_url, sourceUrl),
      image_urls: (Array.isArray(rawGroup.image_urls) ? rawGroup.image_urls : [])
        .map((u) => optionalUrl(u, sourceUrl))
        .filter(Boolean),
      transcript: cleanMultiline(rawGroup.transcript) || null,
      translation_vi: cleanMultiline(rawGroup.translation_vi) || null,
      questions: []
    };

    rawQuestions.forEach((rawQ, qIdx) => {
      const result = validateQuestion(rawQ, group, exam);
      const label =
        result.questionNumber !== null && result.questionNumber !== undefined
          ? `Câu ${result.questionNumber}`
          : `${groupRef} / câu #${qIdx + 1}`;

      if (result.errors) {
        stats.droppedQuestions += 1;
        dropped.push({ ref: label, reasons: result.errors });
        return;
      }

      const num = result.question.question_number;
      if (num !== null) {
        if (seenNumbers.has(num)) {
          stats.droppedQuestions += 1;
          dropped.push({ ref: label, reasons: ['question_number bị trùng trong đề'] });
          return;
        }
        seenNumbers.add(num);
      }

      group.questions.push(result.question);
      stats.validQuestions += 1;
    });

    if (group.questions.length > 0) exam.groups.push(group);
  });

  stats.validRatio = stats.totalQuestions > 0 ? stats.validQuestions / stats.totalQuestions : 0;

  if (stats.totalQuestions === 0) {
    errors.push('Đề thi không có câu hỏi nào');
  } else if (stats.validRatio < MIN_VALID_RATIO) {
    errors.push(
      `Chỉ ${stats.validQuestions}/${stats.totalQuestions} câu hợp lệ (< ${Math.round(MIN_VALID_RATIO * 100)}%)`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    exam: errors.length === 0 ? exam : null,
    dropped,
    stats
  };
};

/**
 * SHA-256 trên nội dung đề đã chuẩn hóa. Bỏ qua URL media (có thể chứa token thay đổi theo lượt tải).
 */
const computeExamChecksum = (exam) => {
  const payload = {
    title: exam.title,
    groups: exam.groups.map((g) => ({
      toeic_part: g.toeic_part,
      passage_html: g.passage_html,
      transcript: g.transcript,
      translation_vi: g.translation_vi,
      questions: g.questions.map((q) => ({
        question_number: q.question_number,
        question_text: q.question_text,
        options: q.options,
        correct_answer: q.correct_answer,
        explanation_vi: q.explanation_vi,
        transcript: q.transcript
      }))
    }))
  };

  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
};

module.exports = {
  validateExamFeed,
  computeExamChecksum,
  MIN_VALID_RATIO
};
