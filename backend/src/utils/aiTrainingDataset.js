/**
 * Chuẩn hóa câu hỏi Part 5 trong DB thành bản ghi huấn luyện cho model english-qg.
 * - Gán 1 trong 15 chủ đề chuẩn (từ tag study4 hoặc suy ra từ 4 phương án).
 * - Ước lượng trình độ CEFR khi cột cefr_level còn trống.
 * Notebook Kaggle (backend/kaggle/train_english_qg.ipynb) dùng cùng luật cho bộ dữ liệu Kaggle.
 */

const TRAINING_TOPICS = [
  'Từ loại',
  'Thì động từ',
  'Giới từ',
  'Liên từ',
  'Đại từ',
  'Mệnh đề quan hệ',
  'So sánh',
  'Phân từ',
  'Danh động từ & Động từ nguyên mẫu',
  'Thể bị động',
  'Hòa hợp chủ vị',
  'Câu điều kiện',
  'Động từ khuyết thiếu',
  'Từ hạn định & Lượng từ',
  'Từ vựng thương mại'
];

const CEFR_LEVELS = ['A2', 'B1', 'B2', 'C1'];
const OPTION_KEYS = ['A', 'B', 'C', 'D'];
const BLANK = '_______';

// Tag ngữ pháp study4 -> chủ đề chuẩn (xét theo thứ tự ưu tiên)
const GRAMMAR_TAG_RULES = [
  [/^thể( bị động)?$/iu, 'Thể bị động'],
  [/^thì( động từ)?$/iu, 'Thì động từ'],
  [/mệnh đề quan hệ/i, 'Mệnh đề quan hệ'],
  [/phân từ/i, 'Phân từ'],
  [/danh động từ|động từ nguyên mẫu/i, 'Danh động từ & Động từ nguyên mẫu'],
  [/so sánh/i, 'So sánh'],
  [/điều kiện/i, 'Câu điều kiện'],
  [/khuyết thiếu|động từ tình thái/i, 'Động từ khuyết thiếu'],
  [/hòa hợp|chủ ngữ.*động từ/i, 'Hòa hợp chủ vị'],
  [/lượng từ|hạn định/i, 'Từ hạn định & Lượng từ'],
  [/đại từ/i, 'Đại từ'],
  [/liên từ/i, 'Liên từ'],
  [/giới từ/i, 'Giới từ']
];

const PREPOSITIONS = new Set([
  'in', 'on', 'at', 'by', 'for', 'from', 'with', 'within', 'during', 'despite', 'throughout', 'among',
  'between', 'into', 'onto', 'toward', 'towards', 'until', 'since', 'without', 'about', 'above', 'below',
  'across', 'along', 'beyond', 'regarding', 'concerning', 'except', 'unlike', 'like', 'via', 'per', 'upon',
  'through', 'after', 'before', 'behind', 'beside', 'besides', 'under', 'over', 'around', 'near', 'of',
  'to', 'off', 'out of', 'prior to', 'due to', 'because of', 'in spite of', 'instead of', 'according to',
  'as of', 'in addition to', 'on behalf of', 'as well as', 'aside from', 'apart from', 'next to', 'ahead of',
  'in front of', 'together with', 'owing to', 'thanks to', 'as', 'against', 'beneath', 'past', 'inside', 'outside'
]);
const CONJUNCTIONS = new Set([
  'although', 'though', 'because', 'since', 'unless', 'whereas', 'while', 'if', 'once', 'whether',
  'so that', 'as soon as', 'even though', 'even if', 'provided that', 'providing that', 'as long as',
  'in order that', 'until', 'before', 'after', 'when', 'whenever', 'but', 'and', 'or', 'so', 'yet', 'nor',
  'however', 'therefore', 'moreover', 'otherwise', 'nevertheless', 'consequently', 'furthermore',
  'meanwhile', 'instead', 'also', 'as', 'as if', 'now that', 'in case', 'only if', 'thus', 'hence', 'besides',
  'either', 'neither', 'both', 'not only', 'rather than', 'so as to', 'in order to', 'whereby'
]);
const PRONOUNS = new Set([
  'i', 'me', 'my', 'mine', 'myself', 'you', 'your', 'yours', 'yourself', 'yourselves', 'he', 'him', 'his',
  'himself', 'she', 'her', 'hers', 'herself', 'it', 'its', 'itself', 'we', 'us', 'our', 'ours', 'ourselves',
  'they', 'them', 'their', 'theirs', 'themselves', 'one', 'oneself', 'each other', 'one another',
  'someone', 'anyone', 'everyone', 'no one', 'somebody', 'anybody', 'everybody', 'nobody', 'those', 'these'
]);
const RELATIVES = new Set([
  'who', 'whom', 'whose', 'which', 'that', 'where', 'when', 'what', 'whoever', 'whichever', 'whatever',
  'why', 'whomever', 'wherever', 'how'
]);
const MODALS = new Set([
  'must', 'should', 'may', 'might', 'can', 'could', 'would', 'will', 'shall', 'ought to', 'have to',
  'has to', 'had to', 'need to', 'needs to', 'be able to', 'had better'
]);
const QUANTIFIERS = new Set([
  'each', 'every', 'all', 'few', 'a few', 'little', 'a little', 'much', 'many', 'several', 'any', 'some',
  'both', 'either', 'neither', 'most', 'none', 'no', 'another', 'other', 'others', 'the other',
  'a number of', 'the number of', 'an amount of', 'plenty of', 'a lot of', 'lots of', 'a great deal of',
  'enough', 'less', 'fewer', 'more', 'whole', 'entire', 'such'
]);
const AUXILIARIES = new Set([
  'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must', 'have', 'has', 'had',
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'do', 'does', 'did'
]);
const BE_FORMS = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being']);

const normalizeText = (s) => String(s || '').trim().replace(/\s+/g, ' ');
const lowerOpt = (s) => normalizeText(s).toLowerCase().replace(/[.,;:!?]+$/g, '');

/** Đưa mọi kiểu chỗ trống (___, ----, (......)) về dạng chuẩn "_______". */
const normalizeBlank = (question) =>
  normalizeText(question)
    .replace(/\(\s*[_.\-…]{2,}\s*\)/g, BLANK)
    .replace(/_{2,}|-{4,}|\.{4,}|…{2,}/g, BLANK);

const countBlanks = (question) => (String(question).match(/_{3,}/g) || []).length;

const wordStem = (word) => {
  const w = String(word).toLowerCase().replace(/[^a-z]/g, '');
  return w.length >= 4 ? w.slice(0, 4) : w;
};

const lastWord = (opt) => {
  const toks = lowerOpt(opt).split(' ').filter(Boolean);
  return toks[toks.length - 1] || '';
};

/** >= 3/4 phương án chung 4 ký tự đầu của từ chính (bỏ trợ động từ) -> cùng gốc từ. */
const sharesRoot = (opts) => {
  const counts = {};
  for (const o of opts) {
    const s = wordStem(lastWord(o));
    if (!s) continue;
    counts[s] = (counts[s] || 0) + 1;
    if (counts[s] >= 3) return true;
  }
  return false;
};

const allIn = (opts, set) => opts.every((o) => set.has(o));

/**
 * Suy ra chủ đề từ 4 phương án (dùng khi không có tag).
 * @param {string[]} options
 * @returns {string}
 */
const classifyByOptions = (options) => {
  const opts = options.map(lowerOpt).filter(Boolean);
  if (opts.length < 4) return 'Từ vựng thương mại';

  if (allIn(opts, RELATIVES)) return 'Mệnh đề quan hệ';
  if (allIn(opts, PRONOUNS)) return 'Đại từ';
  if (allIn(opts, MODALS)) return 'Động từ khuyết thiếu';
  if (allIn(opts, QUANTIFIERS) && !allIn(opts, PREPOSITIONS)) return 'Từ hạn định & Lượng từ';
  if (opts.every((o) => PREPOSITIONS.has(o) || CONJUNCTIONS.has(o))) {
    const conjOnly = opts.filter((o) => CONJUNCTIONS.has(o) && !PREPOSITIONS.has(o)).length;
    return conjOnly >= 2 ? 'Liên từ' : 'Giới từ';
  }

  if (sharesRoot(opts)) {
    const tokens = opts.map((o) => o.split(' '));
    const hasPassive = tokens.some(
      (t) => t.length >= 2 && BE_FORMS.has(t[t.length - 2]) && /(ed|en|wn|ne|t)$/.test(t[t.length - 1])
    );
    const hasAux = tokens.some((t) => t.length >= 2 && AUXILIARIES.has(t[0]));
    const comparative =
      opts.some((o) => /^(more|most|less|least) /.test(o)) ||
      (opts.some((o) => /est$/.test(o)) && opts.some((o) => /er$/.test(o)));
    const gerundInf = opts.some((o) => /^to [a-z]+$/.test(o)) && opts.some((o) => /ing$/.test(o));
    const participle =
      opts.some((o) => /ing$/.test(o)) && opts.some((o) => /ed$/.test(o)) &&
      opts.filter((o) => /(ing|ed)$/.test(o)).length >= 3;

    if (comparative) return 'So sánh';
    if (hasPassive && hasAux) return 'Thể bị động';
    if (hasAux) return 'Thì động từ';
    if (gerundInf) return 'Danh động từ & Động từ nguyên mẫu';
    if (participle) return 'Phân từ';
    return 'Từ loại';
  }

  return 'Từ vựng thương mại';
};

/**
 * Chủ đề chuẩn cho 1 câu hỏi: giữ nguyên nếu đã chuẩn, map từ tag study4, cuối cùng suy ra từ phương án.
 * @param {string|null} rawTopic  vd. "[Grammar] Liên từ; [Part 5] Câu hỏi ngữ pháp"
 * @param {string[]} options
 */
const mapTopic = (rawTopic, options) => {
  const topic = normalizeText(rawTopic);
  if (TRAINING_TOPICS.includes(topic)) return topic;

  const grammarTags = (topic.match(/\[Grammar\]\s*[^;[]+/gi) || []).map((t) => t.replace(/\[Grammar\]\s*/i, '').trim());
  for (const [re, mapped] of GRAMMAR_TAG_RULES) {
    if (grammarTags.some((t) => re.test(t))) return mapped;
  }
  if (/từ loại/i.test(topic)) return 'Từ loại';
  if (/từ vựng/i.test(topic)) return classifyByOptions(options) === 'Từ loại' ? 'Từ loại' : 'Từ vựng thương mại';
  // Chủ đề tự do do admin nhập (vd. "Giới từ chỉ thời gian")
  for (const t of TRAINING_TOPICS) {
    if (topic.toLowerCase().includes(t.toLowerCase())) return t;
  }
  return classifyByOptions(options);
};

/**
 * Ước lượng CEFR theo độ dài câu và độ dài từ (heuristic, có thể chỉnh lại bằng tay trong DB).
 * score = số từ + 2 × số từ dài (>= 10 ký tự) + 3 nếu phương án trung bình dài (>= 9 ký tự)
 */
const estimateCefr = (question, options = []) => {
  const words = normalizeText(question).replace(/_{3,}/g, ' ').split(/\s+/).filter((w) => /[a-z]/i.test(w));
  const longWords = words.filter((w) => w.replace(/[^a-z]/gi, '').length >= 10 && !/^[A-Z]/.test(w)).length;
  const optLen = options.length
    ? options.reduce((s, o) => s + normalizeText(o).length, 0) / options.length
    : 0;
  const score = words.length + 2 * longWords + (optLen >= 9 ? 3 : 0);
  if (score <= 13) return 'A2';
  if (score <= 19) return 'B1';
  if (score <= 27) return 'B2';
  return 'C1';
};

/**
 * Chuyển 1 câu hỏi DB (kèm options [{option_label, option_text}]) thành bản ghi huấn luyện.
 * Trả về { record } hoặc { error } nếu câu không đủ chuẩn.
 */
const toTrainingRecord = (q) => {
  const options = {};
  for (const opt of q.options || []) {
    const label = String(opt.option_label || '').trim().toUpperCase();
    if (OPTION_KEYS.includes(label)) options[label] = normalizeText(opt.option_text);
  }
  if (OPTION_KEYS.some((k) => !options[k])) return { error: 'thiếu phương án' };
  if (new Set(OPTION_KEYS.map((k) => options[k].toLowerCase())).size < 4) return { error: 'phương án trùng' };

  const correct = String(q.correct_answer || '').trim().toUpperCase();
  if (!OPTION_KEYS.includes(correct)) return { error: 'đáp án không hợp lệ' };

  const questionText = normalizeBlank(q.question_text);
  if (countBlanks(questionText) !== 1) return { error: 'không đúng 1 chỗ trống' };

  const explanation = normalizeText(q.explanation_vi);
  if (explanation.length < 20) return { error: 'thiếu giải thích' };

  const optionList = OPTION_KEYS.map((k) => options[k]);
  const level = CEFR_LEVELS.includes(String(q.cefr_level || '').toUpperCase())
    ? String(q.cefr_level).toUpperCase()
    : estimateCefr(questionText, optionList);

  return {
    record: {
      id: q.id,
      source: q.is_ai_generated ? 'db_ai_approved' : 'db_human',
      question_text: questionText,
      toeic_part: 'Part5',
      cefr_level: level,
      cefr_estimated: !q.cefr_level,
      topic: mapTopic(q.topic, optionList),
      options,
      correct_answer: correct,
      explanation_vi: explanation
    }
  };
};

module.exports = {
  TRAINING_TOPICS,
  CEFR_LEVELS,
  normalizeBlank,
  countBlanks,
  classifyByOptions,
  mapTopic,
  estimateCefr,
  toTrainingRecord
};
