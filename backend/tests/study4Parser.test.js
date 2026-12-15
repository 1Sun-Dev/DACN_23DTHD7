const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { parseStudy4Html } = require('../src/crawlers/study4/study4Parser');
const { validateExamFeed } = require('../src/utils/examFeedValidator');
const { scrubDetails, assertClean } = require('../src/scripts/scrubStudy4Fixture');

const FIXTURES = path.join(__dirname, 'fixtures/study4');
const detailsHtml = fs.readFileSync(path.join(FIXTURES, 'study4-6852-details.html'), 'utf8');
const resultHtml = fs.readFileSync(path.join(FIXTURES, 'study4-6852-result.html'), 'utf8');

const { feed, warnings } = parseStudy4Html({ detailsHtml, resultHtml });
const allQuestions = feed.groups.flatMap((g) => g.questions);
const q = (n) => allQuestions.find((x) => x.question_number === n);
const groupOf = (n) => feed.groups.find((g) => g.questions.some((x) => x.question_number === n));

const tests = [
  ['thông tin đề: id, tiêu đề, URL nguồn, thời lượng', () => {
    assert.strictEqual(feed.source_exam_id, 'study4-6852');
    assert.strictEqual(feed.title, 'TOEIC LR Collection 1 Test 1');
    assert.strictEqual(feed.source_url, 'https://study4.com/tests/6852/toeic-lr-collection-1-test-1/');
    assert.strictEqual(feed.duration_minutes, 120);
    assert.deepStrictEqual(warnings, []);
  }],

  ['đủ 200 câu, đúng số câu từng Part, số nhóm đúng', () => {
    assert.strictEqual(allQuestions.length, 200);
    const perPart = {};
    for (const g of feed.groups) perPart[g.toeic_part] = (perPart[g.toeic_part] || 0) + g.questions.length;
    assert.deepStrictEqual(perPart, { Part1: 6, Part2: 25, Part3: 39, Part4: 30, Part5: 30, Part6: 16, Part7: 54 });
    assert.strictEqual(feed.groups.filter((g) => g.questions.length > 1).length, 42);
  }],

  ['Part 1: audio + ảnh + transcript, phương án trống', () => {
    const q1 = q(1);
    assert.ok(q1.audio_url.startsWith('https://s4-media1.study4.com/') && q1.audio_url.endsWith('.mp3'));
    assert.ok(q1.image_url.startsWith('https://s4-media1.study4.com/') && q1.image_url.endsWith('.jpg'));
    assert.ok(q1.transcript.includes('(A) Some people are waiting in line.'));
    assert.deepStrictEqual(Object.values(q1.options), ['', '', '', '']);
  }],

  ['Part 2: đúng 3 phương án', () => {
    assert.deepStrictEqual(Object.keys(q(7).options), ['A', 'B', 'C']);
    assert.strictEqual(q(7).correct_answer, 'C');
  }],

  ['Part 3: nhóm 3 câu dùng chung audio + transcript hội thoại', () => {
    const g = groupOf(32);
    assert.deepStrictEqual(g.questions.map((x) => x.question_number), [32, 33, 34]);
    assert.ok(g.audio_url.endsWith('32-34_audio.1a26d6ea.mp3'));
    assert.ok(g.transcript.startsWith('W1: Hi, good morning.'));
    assert.strictEqual(q(32).question_text, 'Why has the woman come to the office?');
  }],

  ['Part 3: nhóm có biểu đồ lấy được ảnh', () => {
    assert.ok(groupOf(62).image_urls[0].includes('62-64_updated_resized'));
  }],

  ['Part 5: đề bài, đáp án, lời giải có xuống dòng, nhãn dạng câu', () => {
    const q101 = q(101);
    assert.ok(q101.question_text.startsWith('Throughout the onboarding program'));
    assert.strictEqual(q101.options.A, 'productive');
    assert.strictEqual(q101.correct_answer, 'A');
    assert.ok(q101.explanation_vi.includes('Giải thích:\n'));
    assert.ok(q(117).topic.includes('[Grammar] Đại từ'));
  }],

  ['Part 6: đoạn văn chứa chỗ trống, có bản dịch, câu không có đề bài', () => {
    const g = groupOf(131);
    assert.ok(g.passage_html.includes('--(131)--') && g.passage_html.includes('Library Reopens'));
    assert.ok(g.translation_vi && g.translation_vi.length > 100);
    assert.strictEqual(g.transcript, null);
    assert.strictEqual(q(131).question_text, '');
  }],

  ['Part 7: đoạn văn có bảng được giữ, nhóm 5 câu', () => {
    const g = groupOf(176);
    assert.strictEqual(g.questions.length, 5);
    assert.ok(g.passage_html.includes('<table'));
  }],

  ['mọi câu có lời giải; câu Listening có transcript', () => {
    assert.strictEqual(allQuestions.filter((x) => !x.explanation_vi).length, 0);
    const listeningSingles = allQuestions.filter((x) => x.question_number <= 31);
    assert.ok(listeningSingles.every((x) => x.transcript));
  }],

  ['chỉ có trang chi tiết: đáp án vẫn đủ và khớp bảng đáp án', () => {
    const detailsOnly = parseStudy4Html({ detailsHtml }).feed.groups.flatMap((g) => g.questions);
    const mismatch = detailsOnly.filter((x) => x.correct_answer !== q(x.question_number).correct_answer);
    assert.strictEqual(mismatch.length, 0);
    assert.ok(detailsOnly.every((x) => x.topic === null));
  }],

  ['đi qua validator: 200/200 câu hợp lệ', () => {
    const res = validateExamFeed(feed);
    assert.strictEqual(res.valid, true, JSON.stringify(res.errors));
    assert.strictEqual(res.stats.validQuestions, 200);
    const p7 = res.exam.groups.find((g) => g.questions[0].question_number === 176);
    assert.ok(p7.passage_html.includes('<table'), 'sanitizer phải giữ bảng');
  }],

  ['HTML không phải study4 bị từ chối (400)', () => {
    assert.throws(() => parseStudy4Html({ detailsHtml: '<html><body>hello</body></html>' }), (e) => e.statusCode === 400);
    assert.throws(() => parseStudy4Html({}), (e) => e.statusCode === 400);
  }],

  ['file mẫu đã làm sạch không còn dữ liệu đăng nhập', () => {
    assertClean(detailsHtml, 'details');
    assertClean(resultHtml, 'result');
  }],

  ['scrubber từ chối trang không có câu hỏi', () => {
    assert.throws(() => scrubDetails('<html><head><link rel="canonical" href="https://study4.com/tests/1/x/"></head></html>'));
  }]
];

let failed = 0;
console.log('🧪 [Test Suite] Parser study4 (file mẫu đề 6852 đã làm sạch)');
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
