const os = require('os');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

const int = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};

/** Cấu hình worker, đọc từ study4-worker/.env (không lên git) */
const config = {
  port: int(process.env.PORT, 11500),
  token: (process.env.STUDY4_WORKER_TOKEN || '').trim(),
  study4Base: (process.env.STUDY4_BASE_URL || 'https://study4.com').replace(/\/+$/, ''),
  profileDir: process.env.STUDY4_PROFILE_DIR || path.join(os.homedir(), '.vibeenglish', 'study4-profile'),
  headless: process.env.STUDY4_HEADLESS !== 'false',
  crawlDelayMs: Math.max(int(process.env.CRAWL_DELAY_MS, 5000), 2000),
  maxPerJob: Math.min(Math.max(int(process.env.CRAWL_MAX_PER_JOB, 3), 1), 10),
  catalogMaxPages: Math.min(Math.max(int(process.env.CATALOG_MAX_PAGES, 5), 1), 20),
  dailyAt: (process.env.CRAWL_DAILY_AT || '03:00').trim(),
  dailyLimit: Math.max(int(process.env.CRAWL_DAILY_LIMIT, 2), 0),
  backendWebhookUrl: (process.env.BACKEND_WEBHOOK_URL || '').trim(),
  webhookSecret: (process.env.EXAM_SYNC_WEBHOOK_SECRET || '').trim(),
  ollamaUrl: (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, ''),
  userAgent:
    process.env.STUDY4_USER_AGENT ||
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
};

const MIN_TOKEN_LENGTH = 32;

module.exports = { config, MIN_TOKEN_LENGTH };
