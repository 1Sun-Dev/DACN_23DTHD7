/**
 * Đồng bộ đề tự động: lịch chạy, webhook có khóa, trạng thái, lệnh CLI và nhật ký.
 * Dùng examSyncModel giả – không đụng DB thật.
 */
const assert = require('assert');
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';
delete process.env.EXAM_SOURCE_URL; // dùng feed mẫu có sẵn
const store = require('./helpers/fakeExamSyncModel');
const app = require('../src/app');
const scheduler = require('../src/jobs/examSyncScheduler');
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));

let port;
const call = (method, urlPath, headers = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: urlPath, headers }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : {} }));
    });
    req.on('error', reject);
    req.end();
  });
const adminAuth = { Authorization: `Bearer ${jwt.sign({ userId: 1, role: 'Admin' }, process.env.JWT_SECRET)}` };
const SECRET = 'webhook-secret-0123456789';

const tests = [
  ['lịch: tắt khi để trống, tối thiểu 5 phút khi bật', async () => {
    delete process.env.EXAM_SYNC_INTERVAL_MINUTES;
    assert.strictEqual(scheduler.start(), false);
    process.env.EXAM_SYNC_INTERVAL_MINUTES = '2';
    assert.strictEqual(scheduler.start(), true);
    const s = scheduler.getStatus();
    assert.strictEqual(s.intervalMinutes, 5);
    assert.ok(s.nextRunAt instanceof Date);
    scheduler.stop();
  }],
  ['lượt tự động nhập đề mới, lượt sau NO_UPDATE (chống trùng theo mã đề + checksum)', async () => {
    const first = await scheduler.runOnce('schedule');
    assert.strictEqual(first.status, 'DOWNLOADED');
    assert.ok(first.newExamsCount > 0);
    const second = await scheduler.runOnce('schedule');
    assert.strictEqual(second.status, 'NO_UPDATE');
    assert.strictEqual(second.newExamsCount, 0);
    const log = store.logs[store.logs.length - 1];
    assert.strictEqual(log.trigger_type, 'feed');
    assert.strictEqual(log.triggered_by, null);
    assert.ok(Number.isInteger(log.execution_time_ms));
    assert.strictEqual(scheduler.getStatus().lastStatus, 'NO_UPDATE');
  }],
  ['webhook: chưa có khóa → 404, sai khóa → 401, đúng khóa → chạy đồng bộ', async () => {
    delete process.env.EXAM_SYNC_WEBHOOK_SECRET;
    assert.strictEqual((await call('POST', '/api/exam-sync/webhook')).status, 404);
    process.env.EXAM_SYNC_WEBHOOK_SECRET = SECRET;
    assert.strictEqual((await call('POST', '/api/exam-sync/webhook', { 'X-Sync-Secret': 'wrong' })).status, 401);
    assert.strictEqual((await call('POST', '/api/exam-sync/webhook')).status, 401);
    const before = store.logs.length;
    const ok = await call('POST', '/api/exam-sync/webhook', { 'X-Sync-Secret': SECRET });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.body.data.status, 'NO_UPDATE');
    assert.strictEqual(store.logs.length, before + 1);
  }],
  ['khóa webhook ngắn hơn 16 ký tự bị coi như tắt', async () => {
    process.env.EXAM_SYNC_WEBHOOK_SECRET = 'short';
    assert.strictEqual((await call('POST', '/api/exam-sync/webhook', { 'X-Sync-Secret': 'short' })).status, 404);
  }],
  ['GET /schedule: cần đăng nhập Admin/Teacher, trả trạng thái lịch + webhook', async () => {
    assert.strictEqual((await call('GET', '/api/exam-sync/schedule')).status, 401);
    process.env.EXAM_SYNC_WEBHOOK_SECRET = SECRET;
    const res = await call('GET', '/api/exam-sync/schedule', adminAuth);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.webhookEnabled, true);
    assert.strictEqual(res.body.data.lastTrigger, 'webhook');
    assert.ok(!('EXAM_SYNC_WEBHOOK_SECRET' in res.body.data) && !JSON.stringify(res.body).includes(SECRET));
  }],
  ['CLI: nhập file JSON → log trigger_type = cli; file lỗi → mã thoát 1', async () => {
    const preload = path.join(__dirname, 'helpers/fakeExamSyncModel.js');
    const stubDb = path.join(__dirname, 'helpers/stubDbPoolEnd.js');
    const feed = path.join(__dirname, '../src/mocks/remoteExamsFeed.json');
    const out = execFileSync('node', ['-r', stubDb, '-r', preload, path.join(__dirname, '../src/scripts/syncExams.js'), feed], { encoding: 'utf-8' });
    assert.match(out, /Kết quả: DOWNLOADED/);
    assert.match(out, /trigger=cli/);
    let code = 0;
    try {
      execFileSync('node', ['-r', stubDb, '-r', preload, path.join(__dirname, '../src/scripts/syncExams.js'), 'khong-co-file.json'], { encoding: 'utf-8', stdio: 'pipe' });
    } catch (err) {
      code = err.status;
    }
    assert.strictEqual(code, 1);
  }]
];

(async () => {
  const server = app.listen(0);
  port = server.address().port;
  let failed = 0;
  console.log('🧪 [Test Suite] Đồng bộ đề tự động (lịch, webhook, CLI)');
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`  ✅ ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`  ❌ ${name}\n     ${err.stack}`);
    }
  }
  scheduler.stop();
  server.close();
  console.log(`\n${tests.length - failed}/${tests.length} test đạt`);
  process.exit(failed > 0 ? 1 : 0);
})();
