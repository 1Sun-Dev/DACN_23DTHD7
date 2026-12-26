const examCrawlService = require('../services/examCrawlService');
const worker = require('../services/study4WorkerClient');

/**
 * Theo dõi lượt lấy đề study4 đang chạy: cứ vài giây hỏi worker, đề nào xong thì nhập.
 * Server khởi động lại (Render thức dậy) thì lượt dang dở được theo dõi tiếp.
 */
const POLL_MS = Math.max(Number(process.env.EXAM_CRAWL_POLL_SECONDS) || 15, 5) * 1000;
let timer = null;

const tick = async () => {
  try {
    await examCrawlService.pollActiveJob();
  } catch (err) {
    console.warn('⚠️ [ExamCrawl] Lỗi theo dõi lượt lấy đề:', err.message);
  }
};

const start = () => {
  stop();
  if (!worker.isConfigured()) return false;
  timer = setInterval(tick, POLL_MS);
  timer.unref?.();
  setTimeout(tick, 5000).unref?.();
  console.log(`🤖 [ExamCrawl] Theo dõi Study4 Worker mỗi ${POLL_MS / 1000}s`);
  return true;
};

const stop = () => {
  if (timer) clearInterval(timer);
  timer = null;
};

module.exports = { start, stop, tick };
