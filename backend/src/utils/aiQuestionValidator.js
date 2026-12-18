const schema = require('../schemas/aiQuestionSchema.json');
const { findUnknownWords } = require('./englishWords');

const VALID_TOEIC_PARTS = new Set(schema.properties.toeic_part.enum);
const VALID_CEFR_LEVELS = new Set(schema.properties.cefr_level.enum);
const VALID_ANSWERS = new Set(schema.properties.correct_answer.enum);
const OPTION_KEYS = ['A', 'B', 'C', 'D'];

/**
 * Tách và parse JSON từ chuỗi đầu ra thô của mô hình AI.
 */
const parseRawJson = (rawText) => {
  if (rawText && typeof rawText === 'object' && !Array.isArray(rawText)) {
    return { parsed: rawText, error: null };
  }

  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { parsed: null, error: 'Đầu ra AI rỗng hoặc không phải chuỗi ký tự' };
  }

  let cleaned = rawText.trim();
  // Loại bỏ cặp dấu ```json ... ``` nếu model tự thêm
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  try {
    return { parsed: JSON.parse(cleaned), error: null };
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return { parsed: JSON.parse(match[0]), error: null };
      } catch (innerErr) {
        return { parsed: null, error: `Lỗi cú pháp JSON: ${innerErr.message}` };
      }
    }
    return { parsed: null, error: 'Không tìm thấy đối tượng JSON hợp lệ trong đầu ra AI' };
  }
};

const CJK_REGEX = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
const ROOT_ALIGNED_TOPICS = ['thì động từ', 'từ loại'];
const AUXILIARY_WORDS = new Set([
  'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
  'have', 'has', 'had', 'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'do', 'does', 'did', 'not', 'to'
]);

/**
 * Chuẩn hóa đáp án: loại bỏ trợ động từ đứng đầu, lấy từ chính và trích xuất 3 ký tự đầu (stem).
 */
const extractMainStem = (optionText) => {
  const tokens = String(optionText || '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z]/g, ''))
    .filter(Boolean);

  if (tokens.length === 0) return '';

  let idx = 0;
  while (idx < tokens.length - 1 && AUXILIARY_WORDS.has(tokens[idx])) {
    idx += 1;
  }

  const remaining = tokens.slice(idx);
  const mainWord = remaining[remaining.length - 1] || tokens[tokens.length - 1];
  return mainWord.length >= 3 ? mainWord.slice(0, 3) : mainWord;
};

/**
 * Kiểm tra ít nhất 3/4 phương án có chia sẻ chung phần gốc từ (stem >= 3 ký tự đầu) hay không.
 */
const hasSharedWordRoot = (normalizedOptions) => {
  const stems = OPTION_KEYS.map((key) => extractMainStem(normalizedOptions[key])).filter(Boolean);
  if (stems.length < 4) return false;

  const counts = {};
  for (const stem of stems) {
    counts[stem] = (counts[stem] || 0) + 1;
    if (counts[stem] >= 3) return true;
  }
  return false;
};

/**
 * Kiểm định đầu ra câu hỏi AI theo chuẩn backend/src/schemas/aiQuestionSchema.json.
 * @param {string|Object} rawText
 * @param {string} [expectedTopic='']
 * @returns {{ valid: boolean, data?: Object, errors?: string[] }}
 */
const validateAiQuestion = (rawText, expectedTopic = '') => {
  const { parsed, error: parseError } = parseRawJson(rawText);
  if (parseError || !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      errors: [parseError || 'Đầu ra JSON phải là một Object']
    };
  }

  const errors = [];

  const questionText =
    typeof parsed.question_text === 'string' ? parsed.question_text.trim() : '';
  if (questionText.length < 15) {
    errors.push('question_text phải là chuỗi có độ dài tối thiểu 15 ký tự');
  }

  const toeicPart = typeof parsed.toeic_part === 'string' ? parsed.toeic_part.trim() : '';
  if (!VALID_TOEIC_PARTS.has(toeicPart)) {
    errors.push(
      `toeic_part không hợp lệ (${toeicPart || 'trống'}), phải thuộc: ${[...VALID_TOEIC_PARTS].join(', ')}`
    );
  }

  const cefrLevel =
    typeof parsed.cefr_level === 'string' ? parsed.cefr_level.trim().toUpperCase() : '';
  if (!VALID_CEFR_LEVELS.has(cefrLevel)) {
    errors.push(
      `cefr_level không hợp lệ (${cefrLevel || 'trống'}), phải thuộc: ${[...VALID_CEFR_LEVELS].join(', ')}`
    );
  }

  const topic = typeof parsed.topic === 'string' ? parsed.topic.trim() : '';
  if (!topic || topic.length > 150) {
    errors.push('topic phải là chuỗi khác rỗng và không vượt quá 150 ký tự');
  }

  const explanationVi =
    typeof parsed.explanation_vi === 'string' ? parsed.explanation_vi.trim() : '';
  if (explanationVi.length < 20) {
    errors.push('explanation_vi phải là chuỗi có độ dài tối thiểu 20 ký tự');
  }

  const correctAnswer =
    typeof parsed.correct_answer === 'string' ? parsed.correct_answer.trim().toUpperCase() : '';
  if (!VALID_ANSWERS.has(correctAnswer)) {
    errors.push('correct_answer phải là một trong các giá trị: A, B, C, D');
  }

  const rawOptions = parsed.options;
  const normalizedOptions = {};
  if (!rawOptions || typeof rawOptions !== 'object' || Array.isArray(rawOptions)) {
    errors.push('options phải là Object chứa 4 phương án A, B, C, D');
  } else {
    const normalizedLowerSet = new Set();
    for (const key of OPTION_KEYS) {
      const optVal = typeof rawOptions[key] === 'string' ? rawOptions[key].trim() : '';
      if (!optVal) {
        errors.push(`Thiếu hoặc rỗng phương án options.${key}`);
      } else {
        normalizedOptions[key] = optVal;
        normalizedLowerSet.add(optVal.toLowerCase());
      }
    }

    if (Object.keys(normalizedOptions).length === 4 && normalizedLowerSet.size < 4) {
      errors.push('4 phương án A, B, C, D không được trùng lặp nội dung');
    }
  }

  // 1. Chặn lẫn ký tự ngôn ngữ CJK (Trung/Nhật/Hàn)
  const fieldsToCheckCjk = [
    questionText,
    explanationVi,
    topic,
    ...Object.values(normalizedOptions)
  ];
  if (fieldsToCheckCjk.some((text) => CJK_REGEX.test(text))) {
    errors.push('Output chứa ký tự ngôn ngữ không hợp lệ');
  }

  // 2. Chặn đáp án có từ không tồn tại (model 3B hay tự chế dạng từ như "experiencedly")
  for (const key of OPTION_KEYS) {
    const unknown = findUnknownWords(normalizedOptions[key]);
    if (unknown.length > 0) {
      errors.push(`Đáp án ${key} có từ không có trong từ điển tiếng Anh: ${unknown.join(', ')}`);
    }
  }

  // 3. Kiểm tra khớp chủ đề ngữ pháp (Thì động từ / Từ loại phải chia sẻ chung gốc từ)
  const normalizedExpectedTopic = String(expectedTopic || '').trim().toLowerCase();
  const requiresSharedRoot = ROOT_ALIGNED_TOPICS.some((kw) =>
    normalizedExpectedTopic.includes(kw)
  );
  if (
    requiresSharedRoot &&
    Object.keys(normalizedOptions).length === 4 &&
    !hasSharedWordRoot(normalizedOptions)
  ) {
    errors.push(
      `4 đáp án phải cùng một gốc từ để phù hợp với chủ đề '${expectedTopic}'`
    );
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      question_text: questionText,
      toeic_part: toeicPart,
      cefr_level: cefrLevel,
      topic,
      options: normalizedOptions,
      correct_answer: correctAnswer,
      explanation_vi: explanationVi
    }
  };
};

module.exports = {
  validateAiQuestion,
  parseRawJson,
  extractMainStem
};
