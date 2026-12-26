const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const http = require('http');
const path = require('path');

const { parseCatalogPage, isBlockedHtml, getCatalog, clearCatalogCache } = require('../src/catalog');
const { createJobQueue } = require('../src/jobQueue');
const { createApp } = require('../src/server');
const { msUntil, callWebhook } = require('../src/scheduler');
const { normalizeResultUrl, hasPerGroupAudio } = require('../src/study4Session');

const TOKEN = 'a'.repeat(40);
const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixtures/catalog-page.html'), 'utf8');

const listen = (app) =>
  new Promise((resolve) => {
    const server = app.listen(0, () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
const auth = { Authorization: `Bearer ${TOKEN}` };

test('đọc catalog: id, tiêu đề, số câu, số trang', () => {
  const { items, maxPage } = parseCatalogPage(FIXTURE);
  assert.deepStrictEqual(items.map((i) => i.sourceExamId), ['study4-6852', 'study4-6853']);
  assert.strictEqual(items[0].title, 'TOEIC LR Collection 1 Test 1');
  assert.strictEqual(items[0].questions, 200);
  assert.strictEqual(items[0].parts, 7);
  assert.strictEqual(items[0].durationMinutes, 120);
  assert.strictEqual(maxPage, 3);
});

test('catalog: nhiều trang, bị Cloudflare chặn thì báo BLOCKED', async () => {
  clearCatalogCache();
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    return new Response(FIXTURE.replace(/6852/g, url.includes('page=2') ? '7001' : '6852'), { status: 200 });
  };
  const r = await getCatalog({ pages: 2, fetchImpl: fakeFetch, delayMs: 0, refresh: true });
  assert.strictEqual(calls.length, 2);
  assert.ok(r.items.some((i) => i.sourceExamId === 'study4-7001'));

  assert.ok(isBlockedHtml('<title>Just a moment...</title>'));
  const blocked = async () => new Response('<title>Just a moment...</title>', { status: 403 });
  await assert.rejects(getCatalog({ pages: 1, fetchImpl: blocked, refresh: true }), (e) => e.code === 'BLOCKED');
});

test('chuẩn hóa URL kết quả', () => {
  assert.strictEqual(
    normalizeResultUrl('/tests/6852/toeic-lr-collection-1-test-1/results/39982042/?x=1'),
    'https://study4.com/tests/6852/toeic-lr-collection-1-test-1/results/39982042/'
  );
  assert.strictEqual(normalizeResultUrl('/tests/6852/'), null);
});

test('chỉ dùng lại kết quả có audio theo từng nhóm (bài luyện tập)', () => {
  assert.strictEqual(hasPerGroupAudio('<audio class="x"><source src="T1_audio.mp3"></audio>'), false);
  assert.strictEqual(hasPerGroupAudio('<audio><source src="1.mp3"></audio><audio controls><source src="2.mp3"></audio>'), true);
});

test('hàng đợi: tuần tự, lỗi lẻ vẫn chạy tiếp, BLOCKED dừng cả job', async () => {
  const order = [];
  const crawl = async (id) => {
    order.push(id);
    if (id === 2) throw Object.assign(new Error('lỗi lẻ'), { code: 'LAYOUT' });
    if (id === 4) throw Object.assign(new Error('bị chặn'), { code: 'BLOCKED' });
    return { detailsHtml: `<d${id}>`, resultHtml: `<r${id}>`, resultUrl: `u${id}` };
  };
  const q = createJobQueue({ crawl, delayMs: 0, maxPerJob: 5 });
  const job = q.create(['study4-1', 'study4-2', 'study4-3', 'study4-4', 'study4-5'].map((sourceExamId) => ({ sourceExamId })));
  assert.throws(() => q.create([{ sourceExamId: 'study4-9' }]), (e) => e.code === 'BUSY');
  await q._wait(job.id);
  const done = q.get(job.id);
  assert.deepStrictEqual(order, [1, 2, 3, 4]);
  assert.strictEqual(done.status, 'blocked');
  assert.deepStrictEqual(done.items.map((i) => i.status), ['done', 'failed', 'done', 'failed', 'cancelled']);
  assert.deepStrictEqual(q.getHtml(job.id, 'study4-3'), { detailsHtml: '<d3>', resultHtml: '<r3>', resultUrl: 'u3' });
  assert.ok(!('html' in done.items[0]) && done.items[0].ready === true);
  assert.throws(() => q.create([{ sourceExamId: 'abc' }]), (e) => e.code === 'INVALID');
});

test('hàng đợi: hủy giữa chừng, giới hạn số đề mỗi job', async () => {
  let release;
  const crawl = () => new Promise((r) => (release = () => r({ detailsHtml: 'd', resultHtml: 'r', resultUrl: 'u' })));
  const q = createJobQueue({ crawl, delayMs: 60000, maxPerJob: 2 });
  const job = q.create(['study4-1', 'study4-2', 'study4-3'].map((sourceExamId) => ({ sourceExamId })));
  assert.strictEqual(job.total, 2);
  await new Promise((r) => setImmediate(r));
  q.cancel(job.id);
  release();
  await q._wait(job.id);
  const done = q.get(job.id);
  assert.strictEqual(done.status, 'cancelled');
  assert.deepStrictEqual(done.items.map((i) => i.status), ['done', 'cancelled']);
});

test('API: bắt buộc token (Bearer hoặc Basic), health, jobs, lấy HTML', async () => {
  const queue = createJobQueue({ crawl: async () => ({ detailsHtml: 'D', resultHtml: 'R', resultUrl: 'U' }), delayMs: 0 });
  const session = { checkLogin: async () => ({ loggedIn: true }) };
  const catalog = { getCatalog: async () => ({ items: [{ sourceExamId: 'study4-1' }] }) };
  const { server, base } = await listen(createApp({ token: TOKEN, queue, session, catalog }));
  try {
    assert.strictEqual((await fetch(`${base}/health`)).status, 401);
    assert.strictEqual((await fetch(`${base}/health`, { headers: { Authorization: 'Bearer sai' } })).status, 401);
    const basic = 'Basic ' + Buffer.from(`vibeai:${TOKEN}`).toString('base64');
    const h = await (await fetch(`${base}/health`, { headers: { Authorization: basic } })).json();
    assert.strictEqual(h.data.online, true);
    assert.strictEqual(h.data.loggedIn, true);

    assert.strictEqual((await (await fetch(`${base}/catalog`, { headers: auth })).json()).data.items.length, 1);

    const created = await fetch(`${base}/jobs`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ examIds: ['study4-6852'] })
    });
    assert.strictEqual(created.status, 201);
    const { id } = (await created.json()).data;
    await queue._wait(id);
    const job = (await (await fetch(`${base}/jobs/${id}`, { headers: auth })).json()).data;
    assert.strictEqual(job.status, 'succeeded');
    const html = (await (await fetch(`${base}/jobs/${id}/exams/study4-6852`, { headers: auth })).json()).data;
    assert.strictEqual(html.detailsHtml, 'D');
    assert.strictEqual((await fetch(`${base}/jobs/khong-co`, { headers: auth })).status, 404);
  } finally {
    server.close();
  }
});

test('proxy Ollama: đổi Host thành localhost, không chuyển token đi tiếp', async () => {
  let seen;
  const upstream = http.createServer((req, res) => {
    seen = { url: req.url, host: req.headers.host, auth: req.headers.authorization };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ models: [{ name: 'english-qg:latest' }] }));
  });
  await new Promise((r) => upstream.listen(0, r));
  const ollamaUrl = `http://localhost:${upstream.address().port}`;
  const { server, base } = await listen(
    createApp({ token: TOKEN, queue: createJobQueue({ crawl: async () => ({}) }), session: {}, catalog: {}, ollamaUrl })
  );
  try {
    const res = await fetch(`${base}/ollama/api/tags`, { headers: auth });
    assert.strictEqual(res.status, 200);
    assert.strictEqual((await res.json()).models[0].name, 'english-qg:latest');
    assert.deepStrictEqual(seen, { url: '/api/tags', host: `localhost:${upstream.address().port}`, auth: undefined });
    assert.strictEqual((await fetch(`${base}/ollama/api/tags`)).status, 401);
  } finally {
    server.close();
    upstream.close();
  }
});

test('lịch: tính giờ chạy kế tiếp, gọi webhook có khóa', async () => {
  const now = new Date('2026-12-26T02:00:00');
  assert.strictEqual(msUntil('03:00', now), 60 * 60 * 1000);
  assert.strictEqual(msUntil('01:00', now), 23 * 60 * 60 * 1000);
  assert.strictEqual(msUntil('3h', now), null);

  let sent;
  const fakeFetch = async (url, opts) => {
    sent = { url, secret: opts.headers['X-Sync-Secret'], body: JSON.parse(opts.body) };
    return Response.json({ message: 'ok' });
  };
  const r = await callWebhook({ url: 'https://api/x', secret: 's'.repeat(20), limit: 2, fetchImpl: fakeFetch, log: { log() {}, warn() {} } });
  assert.ok(r.ok);
  assert.deepStrictEqual(sent.body, { event: 'crawl.request', limit: 2 });
  assert.strictEqual(sent.secret.length, 20);
});
