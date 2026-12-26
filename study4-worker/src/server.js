const crypto = require('crypto');
const express = require('express');
const { config, MIN_TOKEN_LENGTH } = require('./config');
const { createJobQueue } = require('./jobQueue');
const { createOllamaProxy } = require('./ollamaProxy');
const pkg = require('../package.json');

const LOGIN_CACHE_MS = 15 * 60 * 1000;

const safeEqual = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

/** Nhận "Bearer <token>" hoặc Basic với mật khẩu = token (để dùng được dạng https://user:<token>@host) */
const tokenFromRequest = (req) => {
  const h = req.get('authorization') || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  if (h.startsWith('Basic ')) {
    const decoded = Buffer.from(h.slice(6), 'base64').toString('utf8');
    return decoded.slice(decoded.indexOf(':') + 1);
  }
  return null;
};

/**
 * @param {{ token: string, queue?: any, catalog?: any, session?: any, ollamaUrl?: string, scheduler?: any }} deps
 */
const createApp = ({ token, queue, catalog, session, ollamaUrl = config.ollamaUrl, scheduler = null }) => {
  const app = express();
  app.disable('x-powered-by');

  const loginState = { loggedIn: null, checkedAt: 0, error: null };
  let lastError = null;

  app.use((req, res, next) => {
    const provided = tokenFromRequest(req);
    if (!provided || !safeEqual(provided, token)) {
      return res.status(401).json({ success: false, code: 'UNAUTHORIZED', message: 'Sai hoặc thiếu token của worker' });
    }
    return next();
  });

  // Đặt trước express.json(): proxy cần luồng body gốc
  app.use('/ollama', createOllamaProxy(ollamaUrl));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', async (req, res) => {
    const stale = Date.now() - loginState.checkedAt > LOGIN_CACHE_MS;
    if ((req.query.refresh === '1' || stale) && !queue.activeJobId()) {
      try {
        const r = await session.checkLogin();
        Object.assign(loginState, { loggedIn: r.loggedIn, checkedAt: Date.now(), error: null });
      } catch (err) {
        Object.assign(loginState, { loggedIn: null, checkedAt: Date.now(), error: err.message, errorCode: err.code });
      }
    }
    res.json({
      success: true,
      data: {
        online: true,
        version: pkg.version,
        loggedIn: loginState.loggedIn,
        loginCheckedAt: loginState.checkedAt ? new Date(loginState.checkedAt).toISOString() : null,
        loginError: loginState.error,
        loginErrorCode: loginState.errorCode || null,
        busy: Boolean(queue.activeJobId()),
        activeJobId: queue.activeJobId(),
        ollamaProxy: true,
        schedule: scheduler
          ? { enabled: scheduler.enabled, nextRunAt: scheduler.nextRunAt, lastRunAt: scheduler.lastRunAt, lastResult: scheduler.lastResult }
          : null,
        lastError
      }
    });
  });

  app.get('/catalog', async (req, res) => {
    try {
      const data = await catalog.getCatalog({ pages: req.query.pages, refresh: req.query.refresh === '1' });
      res.json({ success: true, data });
    } catch (err) {
      lastError = err.message;
      res.status(err.code === 'BLOCKED' ? 503 : 502).json({ success: false, code: err.code || 'ERROR', message: err.message });
    }
  });

  app.post('/jobs', (req, res) => {
    const body = req.body || {};
    const exams = Array.isArray(body.exams)
      ? body.exams
      : Array.isArray(body.examIds)
        ? body.examIds.map((sourceExamId) => ({ sourceExamId }))
        : [];
    try {
      const job = queue.create(exams);
      res.status(201).json({ success: true, data: job });
    } catch (err) {
      res.status(err.code === 'BUSY' ? 409 : 400).json({ success: false, code: err.code, message: err.message });
    }
  });

  app.get('/jobs/:id', (req, res) => {
    const job = queue.get(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: 'Không tìm thấy job (worker đã khởi động lại hoặc job quá 24 giờ)' });
    if (job.errorCode) lastError = job.error;
    return res.json({ success: true, data: job });
  });

  app.get('/jobs/:id/exams/:sourceExamId', (req, res) => {
    const html = queue.getHtml(req.params.id, req.params.sourceExamId);
    if (!html) return res.status(404).json({ success: false, message: 'Đề này chưa lấy xong hoặc không có trong job' });
    return res.json({ success: true, data: html });
  });

  app.post('/jobs/:id/cancel', (req, res) => {
    const job = queue.cancel(req.params.id);
    if (!job) return res.status(404).json({ success: false, message: 'Không tìm thấy job' });
    return res.json({ success: true, data: job });
  });

  app.use((req, res) => res.status(404).json({ success: false, message: 'Không có route này' }));
  return app;
};

if (require.main === module) {
  if (config.token.length < MIN_TOKEN_LENGTH) {
    console.error(
      `❌ Cần STUDY4_WORKER_TOKEN (≥ ${MIN_TOKEN_LENGTH} ký tự) trong study4-worker/.env.\n` +
        `   Tạo bằng: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
    );
    process.exit(1);
  }
  const session = require('./study4Session');
  const catalog = require('./catalog');
  const { startScheduler } = require('./scheduler');
  const queue = createJobQueue({ crawl: session.crawlExam, delayMs: config.crawlDelayMs, maxPerJob: config.maxPerJob });
  const scheduler = startScheduler({
    dailyAt: config.dailyAt,
    limit: config.dailyLimit,
    url: config.backendWebhookUrl,
    secret: config.webhookSecret
  });
  const app = createApp({ token: config.token, queue, catalog, session, scheduler });
  app.listen(config.port, () => {
    console.log(`🚀 Study4 Worker chạy tại http://localhost:${config.port}`);
    console.log(`   Ollama chuyển tiếp qua /ollama → ${config.ollamaUrl}`);
    console.log(`   Profile trình duyệt: ${config.profileDir}`);
  });
  const shutdown = async () => {
    await session.closeBrowser();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createApp, tokenFromRequest };
