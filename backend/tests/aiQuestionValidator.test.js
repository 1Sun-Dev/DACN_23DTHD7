const assert = require('assert');
const { validateAiQuestion, parseRawJson, extractMainStem } = require('../src/utils/aiQuestionValidator');

const baseQuestion = () => ({
  question_text: 'The manager ______ the report before the meeting started yesterday.',
  toeic_part: 'Part5',
  cefr_level: 'B1',
  topic: 'Thì động từ',
  options: { A: 'reviews', B: 'reviewed', C: 'will review', D: 'has reviewed' },
  correct_answer: 'B',
  explanation_vi: 'Dùng thì quá khứ đơn vì có mốc thời gian "yesterday" trong câu.'
});

const tests = [
  ['câu hỏi hợp lệ được chấp nhận và chuẩn hóa', () => {
    const q = baseQuestion();
    q.correct_answer = ' b ';
    const res = validateAiQuestion(JSON.stringify(q), 'Thì động từ');
    assert.strictEqual(res.valid, true, JSON.stringify(res.errors));
    assert.strictEqual(res.data.correct_answer, 'B');
  }],

  ['từ chối đáp án có từ tự chế ("experiencedly")', () => {
    const q = baseQuestion();
    q.topic = 'Từ loại';
    q.options = { A: 'expertise', B: 'experts', C: 'experiencedly', D: 'experience' };
    q.correct_answer = 'A';
    const res = validateAiQuestion(JSON.stringify(q), 'Từ loại');
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('Đáp án C') && e.includes('experiencedly')), JSON.stringify(res.errors));
  }],

  ['chấp nhận cụm từ, từ gạch nối, tên riêng và dạng chia trong đáp án', () => {
    const q = baseQuestion();
    q.topic = 'Giới từ';
    q.options = { A: 'in charge of', B: 'pre-event', C: 'on behalf of Ms. Okafor', D: "the company's" };
    const res = validateAiQuestion(JSON.stringify(q), 'Giới từ');
    assert.strictEqual(res.valid, true, JSON.stringify(res.errors));
  }],

  ['parse được JSON bọc trong ```json ... ```', () => {
    const { parsed, error } = parseRawJson('```json\n{"a":1}\n```');
    assert.strictEqual(error, null);
    assert.deepStrictEqual(parsed, { a: 1 });
  }],

  ['parse được JSON lẫn văn bản thừa', () => {
    const { parsed } = parseRawJson('Here you go: {"a":2} thanks');
    assert.deepStrictEqual(parsed, { a: 2 });
  }],

  ['từ chối đầu ra không phải JSON', () => {
    const res = validateAiQuestion('not json at all');
    assert.strictEqual(res.valid, false);
  }],

  ['từ chối correct_answer ngoài A-D', () => {
    const q = baseQuestion();
    q.correct_answer = 'E';
    assert.strictEqual(validateAiQuestion(q).valid, false);
  }],

  ['từ chối phương án trùng lặp', () => {
    const q = baseQuestion();
    q.options.D = 'Reviewed';
    const res = validateAiQuestion(q);
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('trùng lặp')));
  }],

  ['từ chối thiếu phương án', () => {
    const q = baseQuestion();
    delete q.options.C;
    assert.strictEqual(validateAiQuestion(q).valid, false);
  }],

  ['từ chối ký tự CJK lẫn trong giải thích', () => {
    const q = baseQuestion();
    q.explanation_vi += ' 因为过去时';
    const res = validateAiQuestion(q);
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('ngôn ngữ')));
  }],

  ['chủ đề Thì động từ yêu cầu 4 đáp án cùng gốc từ', () => {
    const q = baseQuestion();
    q.options = { A: 'reviewed', B: 'approved', C: 'submitted', D: 'attended' };
    const res = validateAiQuestion(q, 'Thì động từ');
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('gốc từ')));
  }],

  ['chủ đề Giới từ không yêu cầu cùng gốc từ', () => {
    const q = baseQuestion();
    q.topic = 'Giới từ';
    q.options = { A: 'in', B: 'on', C: 'at', D: 'by' };
    assert.strictEqual(validateAiQuestion(q, 'Giới từ').valid, true);
  }],

  ['extractMainStem bỏ trợ động từ đứng đầu', () => {
    assert.strictEqual(extractMainStem('will have reviewed'), 'rev');
    assert.strictEqual(extractMainStem('is being prepared'), 'pre');
  }]
];

let failed = 0;
console.log('🧪 [Test Suite] Kiểm định đầu ra câu hỏi AI (aiQuestionValidator)');
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  ❌ ${name}\n     ${err.message}`);
  }
}

console.log(`\n${tests.length - failed}/${tests.length} test đạt`);
process.exit(failed > 0 ? 1 : 0);
