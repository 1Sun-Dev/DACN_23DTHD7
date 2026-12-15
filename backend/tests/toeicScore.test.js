/**
 * Unit test quy đổi điểm TOEIC (src/utils/toeicScore.js). Chạy: npm run test:toeic-score
 */
const assert = require('assert');
const { computeToeicScore, sectionScore } = require('../src/utils/toeicScore');

const graded = (part, results) => results.map((ok) => ({ toeic_part: part, isCorrect: Boolean(ok) }));

const cases = [
  ['Mỗi phần: 0 câu đúng = 5, đúng hết = 495', () => {
    assert.strictEqual(sectionScore(0, 100), 5);
    assert.strictEqual(sectionScore(100, 100), 495);
  }],
  ['Điểm phần luôn là bội số của 5', () => {
    for (let c = 0; c <= 37; c++) assert.strictEqual(sectionScore(c, 37) % 5, 0);
  }],
  ['Đề full: tổng 10–990 = Listening + Reading', () => {
    const r = computeToeicScore([...graded('Part1', Array(100).fill(1)), ...graded('Part5', Array(100).fill(0))]);
    assert.strictEqual(r.listening.score, 495);
    assert.strictEqual(r.reading.score, 5);
    assert.strictEqual(r.score, 500);
    assert.strictEqual(r.maxScore, 990);
  }],
  ['Đề chỉ có Reading: thang tối đa 495, không cộng Listening', () => {
    const r = computeToeicScore(graded('Part5', [1, 1, 1, 0, 0, 0]));
    assert.strictEqual(r.listening, null);
    assert.strictEqual(r.score, 250);
    assert.strictEqual(r.maxScore, 495);
  }],
  ['Câu General được tính vào Reading', () => {
    const r = computeToeicScore(graded('General', [1, 1]));
    assert.strictEqual(r.reading.total, 2);
    assert.strictEqual(r.score, 495);
  }],
  ['Không có câu nào -> 0/0', () => {
    const r = computeToeicScore([]);
    assert.strictEqual(r.score, 0);
    assert.strictEqual(r.maxScore, 0);
  }]
];

let passed = 0;
for (const [name, fn] of cases) {
  try {
    fn();
    passed += 1;
    console.log(`  ✅ ${name}`);
  } catch (err) {
    console.log(`  ❌ ${name}: ${err.message}`);
  }
}
console.log(`\n${passed}/${cases.length} test đạt`);
process.exit(passed === cases.length ? 0 : 1);
