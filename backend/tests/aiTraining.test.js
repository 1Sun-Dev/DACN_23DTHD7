const assert = require('assert');
const {
  mapTopic,
  classifyByOptions,
  estimateCefr,
  normalizeBlank,
  toTrainingRecord,
  TRAINING_TOPICS
} = require('../src/utils/aiTrainingDataset');
const { hashToken, tokenMatches } = require('../src/services/aiTrainingService');
const kaggleService = require('../src/services/kaggleService');

const opts = (a, b, c, d) => [
  { option_label: 'A', option_text: a },
  { option_label: 'B', option_text: b },
  { option_label: 'C', option_text: c },
  { option_label: 'D', option_text: d }
];

const baseQuestion = () => ({
  id: 1,
  question_text: 'The marketing team has developed a new strategy to ------- customer engagement.',
  correct_answer: 'A',
  explanation_vi: 'Sau "to" chỉ mục đích cần động từ nguyên mẫu; "promote" nghĩa là thúc đẩy.',
  topic: '[Grammar] Danh từ; [Part 5] Câu hỏi từ loại',
  cefr_level: null,
  is_ai_generated: 0,
  options: opts('promote', 'promoting', 'promotion', 'promoter')
});

const tests = [
  ['map tag study4 về chủ đề chuẩn', () => {
    assert.strictEqual(mapTopic('[Grammar] Liên từ; [Part 5] Câu hỏi ngữ pháp', []), 'Liên từ');
    assert.strictEqual(mapTopic('[Grammar] Thể; [Grammar] Thì; [Part 5] Câu hỏi ngữ pháp', []), 'Thể bị động');
    assert.strictEqual(mapTopic('[Grammar] Thì; [Part 5] Câu hỏi từ loại', []), 'Thì động từ');
    assert.strictEqual(mapTopic('[Grammar] Đại từ; [Part 5] Câu hỏi từ loại', []), 'Đại từ');
    assert.strictEqual(mapTopic('[Grammar] Danh từ; [Part 5] Câu hỏi từ loại', []), 'Từ loại');
    assert.strictEqual(
      mapTopic('[Grammar] Danh từ; [Part 5] Câu hỏi từ vựng', ['invoice', 'refund', 'venue', 'quote']),
      'Từ vựng thương mại'
    );
    assert.strictEqual(mapTopic('Thì động từ', []), 'Thì động từ');
  }],

  ['suy ra chủ đề từ 4 phương án khi không có tag', () => {
    assert.strictEqual(classifyByOptions(['during', 'despite', 'into', 'over']), 'Giới từ');
    assert.strictEqual(classifyByOptions(['although', 'because', 'due to', 'unless']), 'Liên từ');
    assert.strictEqual(classifyByOptions(['who', 'whom', 'whose', 'which']), 'Mệnh đề quan hệ');
    assert.strictEqual(classifyByOptions(['they', 'them', 'their', 'themselves']), 'Đại từ');
    assert.strictEqual(classifyByOptions(['approves', 'approved', 'approving', 'have approved']), 'Thì động từ');
    assert.strictEqual(classifyByOptions(['was approved', 'approved', 'is approving', 'approves']), 'Thể bị động');
    assert.strictEqual(classifyByOptions(['efficient', 'more efficient', 'most efficient', 'efficiently']), 'So sánh');
    assert.strictEqual(classifyByOptions(['significant', 'significance', 'signify', 'significantly']), 'Từ loại');
    assert.strictEqual(classifyByOptions(['invoice', 'refund', 'venue', 'quote']), 'Từ vựng thương mại');
    for (const t of [classifyByOptions(['a', 'b', 'c', 'd'])]) assert.ok(TRAINING_TOPICS.includes(t));
  }],

  ['ước lượng CEFR theo độ dài câu', () => {
    assert.strictEqual(estimateCefr('Please _______ the form.', ['sign', 'signs', 'signed', 'signing']), 'A2');
    assert.strictEqual(
      estimateCefr(
        'Notwithstanding considerable organizational restructuring, the subsidiary _______ remarkable profitability throughout the extraordinarily turbulent fiscal year that concluded in December.',
        ['maintained', 'maintenance', 'maintaining', 'maintainable']
      ),
      'C1'
    );
  }],

  ['chuẩn hóa chỗ trống về _______', () => {
    assert.strictEqual(normalizeBlank('We met ------- Friday.'), 'We met _______ Friday.');
    assert.strictEqual(normalizeBlank('We met (.....) Friday.'), 'We met _______ Friday.');
    assert.strictEqual(normalizeBlank('We met __ Friday.'), 'We met _______ Friday.');
  }],

  ['câu DB hợp lệ -> bản ghi huấn luyện', () => {
    const { record, error } = toTrainingRecord(baseQuestion());
    assert.strictEqual(error, undefined);
    assert.strictEqual(record.topic, 'Từ loại');
    assert.ok(['A2', 'B1', 'B2', 'C1'].includes(record.cefr_level));
    assert.strictEqual(record.cefr_estimated, true);
    assert.ok(record.question_text.includes('_______'));
    assert.deepStrictEqual(Object.keys(record.options), ['A', 'B', 'C', 'D']);
    assert.strictEqual(record.source, 'db_human');
  }],

  ['giữ cefr_level có sẵn', () => {
    const { record } = toTrainingRecord({ ...baseQuestion(), cefr_level: 'b1' });
    assert.strictEqual(record.cefr_level, 'B1');
    assert.strictEqual(record.cefr_estimated, false);
  }],

  ['loại câu thiếu phương án / trùng / sai đáp án / không có chỗ trống / thiếu giải thích', () => {
    assert.ok(toTrainingRecord({ ...baseQuestion(), options: opts('a', 'b', 'c', '') }).error);
    assert.ok(toTrainingRecord({ ...baseQuestion(), options: opts('a', 'b', 'a', 'd') }).error);
    assert.ok(toTrainingRecord({ ...baseQuestion(), correct_answer: 'E' }).error);
    assert.ok(toTrainingRecord({ ...baseQuestion(), question_text: 'No blank here at all.' }).error);
    assert.ok(toTrainingRecord({ ...baseQuestion(), explanation_vi: 'ngắn' }).error);
  }],

  ['token lượt train: chỉ lưu hash, so khớp đúng', () => {
    const h = hashToken('abc');
    assert.strictEqual(h.length, 64);
    assert.strictEqual(tokenMatches('abc', h), true);
    assert.strictEqual(tokenMatches('abd', h), false);
    assert.strictEqual(tokenMatches('', h), false);
    assert.strictEqual(tokenMatches('abc', 'zz'), false);
  }],

  ['notebook mẫu có đủ chỗ điền cấu hình và escape đúng JSON', () => {
    const text = kaggleService.buildNotebookText({
      API_BASE: 'https://api.example.com',
      RUN_ID: '5',
      RUN_TOKEN: 'tok"en\\x',
      HF_REPO_ID: ''
    });
    const nb = JSON.parse(text);
    assert.ok(nb.cells.every((c) => typeof c.source === 'string'), 'source của mỗi cell phải là chuỗi');
    const src = nb.cells.map((c) => c.source).join('\n');
    assert.ok(src.includes('API_BASE = "https://api.example.com"'));
    assert.ok(src.includes('RUN_ID = "5"'));
    assert.ok(src.includes('RUN_TOKEN = "tok"en\\x"'));
    assert.ok(!src.includes('__API_BASE__') && !src.includes('__RUN_TOKEN__'));
  }],

  ['chuẩn hóa trạng thái Kaggle', () => {
    assert.strictEqual(kaggleService.normalizeStatus('KERNEL_WORKER_STATUS_RUNNING'), 'running');
    assert.strictEqual(kaggleService.normalizeStatus('CANCEL_ACKNOWLEDGED'), 'cancelacknowledged');
    assert.strictEqual(kaggleService.normalizeStatus('complete'), 'complete');
    assert.strictEqual(kaggleService.normalizeStatus('ERROR'), 'error');
  }]
];

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`❌ ${name}\n   ${err.message}`);
  }
}
console.log(`\n${tests.length - failed}/${tests.length} test đạt`);
process.exit(failed ? 1 : 0);
