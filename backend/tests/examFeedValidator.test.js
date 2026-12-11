const assert = require('assert');
const { validateExamFeed, computeExamChecksum } = require('../src/utils/examFeedValidator');
const { sanitizePassageHtml } = require('../src/utils/htmlSanitizer');

const AUDIO = 'https://cdn.example.com/audio.mp3';

const p5 = (n, overrides = {}) => ({
  question_number: n,
  question_text: `The report ------- by the manager yesterday (${n}).`,
  options: { A: 'review', B: 'reviewed', C: 'reviewing', D: 'reviews' },
  correct_answer: 'B',
  ...overrides
});

const baseFeed = () => ({
  source: 'study4',
  source_exam_id: 'study4-6852',
  source_url: 'https://study4.com/tests/6852/x/',
  title: '  TOEIC   Test 1 ',
  duration_minutes: 120,
  groups: [
    { toeic_part: 'Part1', audio_url: AUDIO, questions: [{ question_number: 1, options: { A: '', B: '', C: '', D: '' }, correct_answer: 'C', image_url: '/img/p1.png' }] },
    { toeic_part: 'Part2', audio_url: AUDIO, questions: [{ question_number: 7, options: { A: '', B: '', C: '' }, correct_answer: 'A' }] },
    {
      ref: 'g-131-134',
      toeic_part: 'Part6',
      passage_html: '<p onclick="x()">Dear staff, <script>alert(1)</script>please -------.</p>',
      questions: [131, 132, 133, 134].map((n) => ({
        question_number: n,
        options: { A: 'a1', B: 'b1', C: 'c1', D: 'd1' },
        correct_answer: 'D'
      }))
    },
    ...[101, 102, 103, 104].map((n) => ({ toeic_part: 'Part5', questions: [p5(n)] }))
  ]
});

const tests = [
  ['đề hợp lệ đủ loại Part được chấp nhận và chuẩn hóa', () => {
    const res = validateExamFeed(baseFeed());
    assert.strictEqual(res.valid, true, JSON.stringify(res));
    assert.strictEqual(res.exam.title, 'TOEIC Test 1');
    assert.strictEqual(res.stats.validQuestions, 10);
    const part6 = res.exam.groups.find((g) => g.toeic_part === 'Part6');
    assert.ok(!part6.passage_html.includes('script'));
    assert.ok(!part6.passage_html.includes('onclick'));
    const part1 = res.exam.groups[0].questions[0];
    assert.strictEqual(part1.image_url, 'https://study4.com/img/p1.png');
  }],

  ['định dạng cũ { questions } được chuyển thành groups', () => {
    const res = validateExamFeed({ source_exam_id: 'x', title: 'T', questions: [p5(1, { toeic_part: 'Part5' })] });
    assert.strictEqual(res.valid, true, JSON.stringify(res));
    assert.strictEqual(res.exam.groups.length, 1);
  }],

  ['Part 2 có phương án D bị loại', () => {
    const feed = baseFeed();
    feed.groups[1].questions[0].options.D = 'extra';
    const res = validateExamFeed(feed);
    assert.ok(res.dropped.some((d) => d.ref === 'Câu 7'));
  }],

  ['Part 5 thiếu question_text bị loại', () => {
    const feed = baseFeed();
    feed.groups[3].questions[0].question_text = '';
    const res = validateExamFeed(feed);
    assert.ok(res.dropped.some((d) => d.ref === 'Câu 101'));
    assert.strictEqual(res.valid, true); // 9/10 = 90% vẫn đạt
  }],

  ['dưới 90% câu hợp lệ thì đề bị từ chối', () => {
    const feed = baseFeed();
    feed.groups[3].questions[0].correct_answer = 'E';
    feed.groups[4].questions[0].correct_answer = 'E';
    const res = validateExamFeed(feed);
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors[0].includes('8/10'));
  }],

  ['Listening thiếu audio bị loại', () => {
    const feed = baseFeed();
    delete feed.groups[0].audio_url;
    const res = validateExamFeed(feed);
    assert.ok(res.dropped.some((d) => d.reasons.some((r) => r.includes('thiếu audio'))));
  }],

  ['audio cấp đề dùng được cho Listening', () => {
    const feed = baseFeed();
    delete feed.groups[0].audio_url;
    delete feed.groups[1].audio_url;
    feed.audio_url = AUDIO;
    assert.strictEqual(validateExamFeed(feed).stats.droppedQuestions, 0);
  }],

  ['Part 6 không có đoạn văn bị loại cả nhóm', () => {
    const feed = baseFeed();
    feed.groups[2].passage_html = '';
    const res = validateExamFeed(feed);
    assert.strictEqual(res.stats.droppedQuestions, 4);
    assert.strictEqual(res.valid, false);
  }],

  ['question_number trùng thì câu sau bị loại', () => {
    const feed = baseFeed();
    feed.groups[4].questions[0].question_number = 101;
    const res = validateExamFeed(feed);
    assert.ok(res.dropped.some((d) => d.reasons.includes('question_number bị trùng trong đề')));
  }],

  ['URL javascript: bị loại bỏ', () => {
    const feed = baseFeed();
    feed.groups[0].questions[0].image_url = 'javascript:alert(1)';
    const res = validateExamFeed(feed);
    assert.strictEqual(res.exam.groups[0].questions[0].image_url, null);
  }],

  ['thiếu source_exam_id là lỗi cấp đề', () => {
    const feed = baseFeed();
    delete feed.source_exam_id;
    assert.strictEqual(validateExamFeed(feed).valid, false);
  }],

  ['checksum ổn định và bỏ qua URL media', () => {
    const a = validateExamFeed(baseFeed()).exam;
    const feedB = baseFeed();
    feedB.groups[0].audio_url = 'https://cdn.example.com/audio.mp3?token=abc';
    const b = validateExamFeed(feedB).exam;
    assert.strictEqual(computeExamChecksum(a), computeExamChecksum(b));
    const feedC = baseFeed();
    feedC.groups[3].questions[0].correct_answer = 'A';
    assert.notStrictEqual(computeExamChecksum(a), computeExamChecksum(validateExamFeed(feedC).exam));
  }],

  ['sanitizer giữ bảng, bỏ thẻ lạ nhưng giữ chữ', () => {
    const out = sanitizePassageHtml(
      '<table class="x"><tr><td colspan="2" style="color:red">A</td></tr></table><custom>keep</custom><iframe src="x"></iframe><img src="javascript:1"><img src="https://a.com/b.png" onerror="x">'
    );
    assert.ok(out.includes('<td colspan="2">A</td>'));
    assert.ok(out.includes('keep') && !out.includes('custom'));
    assert.ok(!out.includes('iframe') && !out.includes('javascript') && !out.includes('onerror'));
    assert.ok(out.includes('<img src="https://a.com/b.png">'));
  }]
];

let failed = 0;
console.log('🧪 [Test Suite] Kiểm định ExamFeed (examFeedValidator + htmlSanitizer)');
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
