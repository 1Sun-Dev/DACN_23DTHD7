/**
 * Đồng bộ study4 qua Study4 Worker – backend + MySQL THẬT (DB tạm cục bộ) + worker GIẢ (không gọi study4).
 *
 *   DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=root DB_PASSWORD=123456 DB_NAME=exam_crawler_test DB_SSL=false \
 *     npm run test:exam-crawler
 *
 * Test xóa và tạo lại DB_NAME nên từ chối chạy nếu DB không ở máy này hoặc tên không chứa "test".
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';
require('dotenv').config({ quiet: true });

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
if (!LOCAL_HOSTS.has(process.env.DB_HOST) || !/test/i.test(process.env.DB_NAME || '')) {
  console.error(`⛔ Từ chối chạy: cần DB cục bộ có tên chứa "test" (đang là ${process.env.DB_HOST}/${process.env.DB_NAME}).`);
  process.exit(1);
}

const WORKER_TOKEN = 'w'.repeat(40);
const WEBHOOK_SECRET = 's'.repeat(24);
['CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME'].forEach((k) => delete process.env[k]);
process.env.EXAM_SYNC_WEBHOOK_SECRET = WEBHOOK_SECRET;
process.env.STUDY4_WORKER_TOKEN = WORKER_TOKEN;

const INIT_DIR = path.resolve(__dirname, '../../database/init');
const FIXTURES = path.join(__dirname, 'fixtures/study4');
const DETAILS = fs.readFileSync(path.join(FIXTURES, 'study4-6852-details.html'), 'utf8');
const RESULT = fs.readFileSync(path.join(FIXTURES, 'study4-6852-result.html'), 'utf8');

const resetDatabase = async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true
  });
  const db = process.env.DB_NAME.replace(/[^a-zA-Z0-9_]/g, '');
  await conn.query(`DROP DATABASE IF EXISTS \`${db}\`; CREATE DATABASE \`${db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE \`${db}\`;`);
  for (const f of ['01-init.sql', '02-courses-lessons.sql', '03-vocab-exercises.sql', '04-exams-submissions.sql',
    '05-grades-discussions-notifications.sql', '08-ai-and-sync.sql', '09-exam-crawler.sql', '10-question-group-translation.sql']) {
    await conn.query(fs.readFileSync(path.join(INIT_DIR, f), 'utf8'));
  }
  await conn.query('ALTER TABLE users ADD COLUMN full_name VARCHAR(120) NULL AFTER username, ADD COLUMN phone VARCHAR(20) NULL, ADD COLUMN google_id VARCHAR(64) NULL');
  await conn.end();
};

// ---------------------------------------------------------------- worker giả
const fakeWorker = {
  catalog: ['study4-6852', 'study4-9999', 'study4-7000'].map((id, i) => ({ sourceExamId: id, title: `Đề ${i + 1}` })),
  jobs: new Map(),
  failIds: new Set(['study4-9999']),
  jobStatusOverride: null,
  seq: 0
};
const startFakeWorker = () =>
  new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const send = (status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      if (req.headers.authorization !== `Bearer ${WORKER_TOKEN}`) return send(401, { success: false, code: 'UNAUTHORIZED' });
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        const url = new URL(req.url, 'http://x');
        if (url.pathname === '/health') return send(200, { success: true, data: { online: true, loggedIn: true, busy: false } });
        if (url.pathname === '/catalog') return send(200, { success: true, data: { items: fakeWorker.catalog, fetchedAt: new Date().toISOString() } });
        if (req.method === 'POST' && url.pathname === '/jobs') {
          const { exams } = JSON.parse(raw || '{}');
          const id = `wj-${++fakeWorker.seq}`;
          const items = exams.map((e) =>
            fakeWorker.failIds.has(e.sourceExamId)
              ? { sourceExamId: e.sourceExamId, status: 'failed', error: 'Không tìm thấy nút nộp bài' }
              : { sourceExamId: e.sourceExamId, status: 'done', ready: true }
          );
          fakeWorker.jobs.set(id, { id, status: fakeWorker.jobStatusOverride || 'partial', items });
          return send(201, { success: true, data: { id, items } });
        }
        const m = url.pathname.match(/^\/jobs\/([^/]+)(?:\/exams\/([^/]+))?$/);
        if (m) {
          const job = fakeWorker.jobs.get(m[1]);
          if (!job) return send(404, { success: false, message: 'Không tìm thấy job (worker đã khởi động lại)' });
          if (m[2]) return send(200, { success: true, data: { detailsHtml: DETAILS, resultHtml: RESULT, resultUrl: 'x' } });
          return send(200, { success: true, data: job });
        }
        return send(404, { success: false });
      });
    });
    server.listen(0, () => resolve(server));
  });

// ---------------------------------------------------------------- tiện ích
let pool;
let base;
const tokens = {};
const call = async (method, url, who, body, headers = {}) => {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${tokens[who]}` }), ...headers },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
let service;

test('trạng thái worker + catalog kèm trạng thái trong hệ thống', async () => {
  const h = await call('GET', '/exam-sync/crawler/health', 'admin');
  assert.strictEqual(h.status, 200);
  assert.strictEqual(h.body.data.online, true);
  assert.strictEqual(h.body.data.loggedIn, true);
  assert.ok(!JSON.stringify(h.body).includes(WORKER_TOKEN), 'không được lộ token');

  const c = await call('GET', '/exam-sync/crawler/catalog', 'admin');
  assert.deepStrictEqual(c.body.data.items.map((i) => i.localStatus), ['new', 'new', 'new']);
  assert.strictEqual((await call('GET', '/exam-sync/crawler/health', 'teacher')).status, 403);
});

test('lấy 2 đề mới: 1 đề nhập nháp đủ 200 câu, 1 đề lỗi -> lượt "partial" + thông báo Admin', async () => {
  const started = await call('POST', '/exam-sync/crawler/jobs', 'admin', { limit: 2 });
  assert.strictEqual(started.status, 201, JSON.stringify(started.body));
  const jobId = started.body.data.id;
  assert.deepStrictEqual(started.body.data.items.map((i) => i.source_exam_id), ['study4-6852', 'study4-9999']);

  // lượt khác trong khi đang chạy -> 409
  assert.strictEqual((await call('POST', '/exam-sync/crawler/jobs', 'admin', { limit: 1 })).status, 409);

  const job = (await call('GET', `/exam-sync/crawler/jobs/${jobId}`, 'admin')).body.data; // GET cũng poll
  assert.strictEqual(job.status, 'partial');
  const [ok, bad] = job.items;
  assert.strictEqual(ok.status, 'imported');
  assert.strictEqual(ok.valid_questions, 200);
  assert.ok(ok.exam_id);
  assert.strictEqual(bad.status, 'failed');
  assert.match(bad.error, /nút nộp bài/);

  const [[exam]] = await pool.query('SELECT is_published, source_exam_id FROM exams WHERE id = ?', [ok.exam_id]);
  assert.deepStrictEqual(exam, { is_published: 0, source_exam_id: 'study4-6852' });
  const [[log]] = await pool.query('SELECT trigger_type FROM exam_sync_logs WHERE id = ?', [ok.sync_log_id]);
  assert.strictEqual(log.trigger_type, 'crawler');
  const [[notif]] = await pool.query(
    'SELECT n.title, n.content FROM notifications n JOIN user_notifications un ON un.notification_id = n.id WHERE un.user_id = ?',
    [tokens.adminId]
  );
  assert.match(notif.title, /1 đề nháp mới/);
  assert.match(notif.content, /200\/200 câu hợp lệ/);

  const c = await call('GET', '/exam-sync/crawler/catalog', 'admin');
  assert.strictEqual(c.body.data.items.find((i) => i.sourceExamId === 'study4-6852').localStatus, 'draft');
});

test('lấy lại đề đã có -> "no_update", không tạo bản trùng', async () => {
  fakeWorker.jobStatusOverride = 'succeeded';
  const started = await call('POST', '/exam-sync/crawler/jobs', 'admin', { examIds: ['study4-6852', 'bậy'] });
  assert.strictEqual(started.status, 201);
  assert.strictEqual(started.body.data.total, 1);
  const job = (await call('GET', `/exam-sync/crawler/jobs/${started.body.data.id}`, 'admin')).body.data;
  assert.strictEqual(job.items[0].status, 'no_update');
  assert.strictEqual(job.status, 'succeeded');
  const [[{ n }]] = await pool.query("SELECT COUNT(*) AS n FROM exams WHERE source_exam_id = 'study4-6852'");
  assert.strictEqual(n, 1);
});

test('webhook từ lịch của worker: sai khóa 401, đúng khóa tạo lượt, hết đề mới thì báo', async () => {
  assert.strictEqual((await call('POST', '/exam-sync/webhook', null, { event: 'crawl.request', limit: 1 }, { 'X-Sync-Secret': 'sai' })).status, 401);
  fakeWorker.failIds.clear();
  const r = await call('POST', '/exam-sync/webhook', null, { event: 'crawl.request', limit: 5 }, { 'X-Sync-Secret': WEBHOOK_SECRET });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.strictEqual(r.body.data.total, 2); // 9999 và 7000 còn "new"
  await service.pollActiveJob();
  const [[job]] = await pool.query('SELECT trigger_type, status FROM exam_crawl_jobs WHERE id = ?', [r.body.data.jobId]);
  assert.strictEqual(job.trigger_type, 'webhook');
  assert.ok(['succeeded', 'partial'].includes(job.status));

  // 9999/7000 dùng cùng HTML mẫu của 6852 nên bị coi là trùng nội dung, nhưng catalog không còn đề "new"
  fakeWorker.catalog = fakeWorker.catalog.filter((c) => c.sourceExamId === 'study4-6852');
  const none = await call('POST', '/exam-sync/webhook', null, { event: 'crawl.request', limit: 1 }, { 'X-Sync-Secret': WEBHOOK_SECRET });
  assert.match(none.body.message, /Không có đề mới/);
});

test('worker khởi động lại giữa chừng -> lượt báo lỗi rõ ràng', async () => {
  fakeWorker.catalog.push({ sourceExamId: 'study4-8000', title: 'Đề mới' });
  const started = await call('POST', '/exam-sync/crawler/jobs', 'admin', { limit: 1 });
  fakeWorker.jobs.clear(); // giả lập worker restart
  await service.pollActiveJob();
  const job = (await call('GET', `/exam-sync/crawler/jobs/${started.body.data.id}`, 'admin')).body.data;
  assert.strictEqual(job.status, 'failed');
  assert.match(job.error, /khởi động lại/);
  assert.strictEqual(job.items[0].status, 'cancelled');
});

test('worker chưa cấu hình / sai token -> báo lỗi dễ hiểu', async () => {
  const saved = process.env.STUDY4_WORKER_TOKEN;
  process.env.STUDY4_WORKER_TOKEN = 'x'.repeat(40);
  const h = await call('GET', '/exam-sync/crawler/health', 'admin');
  assert.strictEqual(h.body.data.online, false);
  assert.match(h.body.data.error, /Sai STUDY4_WORKER_TOKEN/);
  process.env.STUDY4_WORKER_TOKEN = '';
  const h2 = await call('GET', '/exam-sync/crawler/health', 'admin');
  assert.strictEqual(h2.body.data.configured, false);
  assert.strictEqual((await call('POST', '/exam-sync/crawler/jobs', 'admin', { limit: 1 })).status, 503);
  process.env.STUDY4_WORKER_TOKEN = saved;
});

test('chép media: chỉ link study4, thay cả <img> trong đoạn văn, lỗi giữ link gốc', async () => {
  const { mirrorFeedMedia, collectMediaUrls } = require('../src/services/mediaService');
  const feed = {
    audio_url: null,
    groups: [
      {
        audio_url: 'https://s4-media1.study4.com/a.mp3',
        image_urls: ['https://s4-media1.study4.com/p.png', 'https://other.example/x.png'],
        passage_html: '<p><img src="https://s4-media1.study4.com/p.png"></p>',
        questions: [{ audio_url: null, image_url: 'https://s4-media1.study4.com/broken.jpg' }]
      }
    ]
  };
  assert.strictEqual(collectMediaUrls(feed).length, 3);
  const fetchImpl = async (url) =>
    url.includes('broken') ? new Response('', { status: 404 }) : new Response(Buffer.from('x'), { headers: { 'content-type': url.endsWith('.mp3') ? 'audio/mpeg' : 'image/png' } });
  const uploads = [];
  const upload = async (src, opts) => {
    uploads.push(opts.resourceType);
    return { secure_url: `https://res.cloudinary.com/demo/${opts.resourceType}/upload/v1/${opts.folder}/${opts.publicId}` };
  };
  const r = await mirrorFeedMedia(feed, { fetchImpl, upload });
  assert.strictEqual(r.mirrored, 2);
  assert.strictEqual(r.failed.length, 1);
  const g = r.feed.groups[0];
  assert.match(g.audio_url, /res\.cloudinary\.com\/demo\/video\//);
  assert.match(g.image_urls[0], /res\.cloudinary\.com\/demo\/image\//);
  assert.strictEqual(g.image_urls[1], 'https://other.example/x.png');
  assert.ok(g.passage_html.includes('res.cloudinary.com'));
  assert.strictEqual(g.questions[0].image_url, 'https://s4-media1.study4.com/broken.jpg');
  assert.deepStrictEqual(uploads.sort(), ['image', 'video']);
});

// ---------------------------------------------------------------- chạy
(async () => {
  await resetDatabase();
  const workerServer = await startFakeWorker();
  process.env.STUDY4_WORKER_URL = `http://127.0.0.1:${workerServer.address().port}`;

  ({ pool } = require('../src/config/db'));
  await require('../src/scripts/migrateExamCrawler').run();
  await require('../src/scripts/migrateExamCrawler').run(); // chạy lại không lỗi

  for (const [username, role] of [['admin', 'Admin'], ['teacher', 'Teacher']]) {
    const [r] = await pool.query("INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, 'x', ?)", [username, `${username}@test.local`, role]);
    tokens[username] = jwt.sign({ userId: r.insertId, email: `${username}@test.local`, role }, process.env.JWT_SECRET);
    if (role === 'Admin') tokens.adminId = r.insertId;
  }

  service = require('../src/services/examCrawlService');
  const app = require('../src/app');
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;

  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`✅ ${name}`);
    } catch (err) {
      failed++;
      console.error(`❌ ${name}\n   ${err.stack}`);
    }
  }
  console.log(`\n${tests.length - failed}/${tests.length} test đạt`);
  server.close();
  workerServer.close();
  await pool.end();
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
