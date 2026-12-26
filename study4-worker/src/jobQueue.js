const crypto = require('crypto');

/**
 * Hàng đợi lấy đề: mỗi lúc chỉ 1 job, các đề trong job chạy tuần tự, giãn cách giữa các đề.
 * Kết quả (HTML) giữ trong RAM 24 giờ để backend kéo về.
 */
const RETAIN_MS = 24 * 60 * 60 * 1000;
const STOP_CODES = new Set(['BLOCKED', 'LOGIN_REQUIRED', 'BROWSER']);

const createJobQueue = ({ crawl, delayMs = 5000, maxPerJob = 3, now = () => Date.now() } = {}) => {
  const jobs = new Map();
  let activeId = null;

  const publicItem = ({ html, ...item }) => ({ ...item, ready: Boolean(html) });
  const publicJob = (job) => ({
    id: job.id,
    status: job.status,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    error: job.error,
    errorCode: job.errorCode,
    total: job.items.length,
    done: job.items.filter((i) => i.status === 'done').length,
    failed: job.items.filter((i) => i.status === 'failed').length,
    items: job.items.map(publicItem)
  });

  const prune = () => {
    for (const [id, job] of jobs) {
      if (job.finishedAt && now() - new Date(job.finishedAt).getTime() > RETAIN_MS) jobs.delete(id);
    }
  };

  const sleep = (ms, job) =>
    new Promise((resolve) => {
      const t = setTimeout(resolve, ms);
      job.wake = () => {
        clearTimeout(t);
        resolve();
      };
    });

  const run = async (job) => {
    job.status = 'running';
    job.startedAt = new Date(now()).toISOString();
    for (let i = 0; i < job.items.length; i++) {
      const item = job.items[i];
      if (job.cancelRequested) {
        item.status = 'cancelled';
        continue;
      }
      item.status = 'running';
      item.startedAt = new Date(now()).toISOString();
      try {
        const res = await crawl(item.study4Id, { onStage: (stage) => (item.stage = stage), testUrl: item.url });
        item.html = { detailsHtml: res.detailsHtml, resultHtml: res.resultHtml };
        item.resultUrl = res.resultUrl;
        item.status = 'done';
        item.stage = null;
      } catch (err) {
        item.status = 'failed';
        item.error = err.message;
        item.errorCode = err.code || 'ERROR';
        if (STOP_CODES.has(err.code)) {
          // Bị chặn / hết phiên: dừng cả job, các đề còn lại không chạy
          job.error = err.message;
          job.errorCode = err.code;
          job.items.slice(i + 1).forEach((rest) => (rest.status = 'cancelled'));
          break;
        }
      } finally {
        item.finishedAt = new Date(now()).toISOString();
      }
      if (i < job.items.length - 1 && !job.cancelRequested) await sleep(delayMs, job);
    }

    const done = job.items.filter((i) => i.status === 'done').length;
    if (job.errorCode === 'BLOCKED') job.status = 'blocked';
    else if (job.cancelRequested) job.status = 'cancelled';
    else if (done === job.items.length) job.status = 'succeeded';
    else if (done > 0) job.status = 'partial';
    else job.status = 'failed';
    job.finishedAt = new Date(now()).toISOString();
    activeId = null;
  };

  return {
    /** @param {Array<{ sourceExamId: string, title?: string }>} exams */
    create(exams) {
      prune();
      if (activeId) {
        const err = new Error(`Đang chạy job ${activeId}, hãy chờ job đó xong`);
        err.code = 'BUSY';
        throw err;
      }
      const items = [];
      for (const e of exams.slice(0, maxPerJob)) {
        const m = String(e.sourceExamId || '').match(/^study4-(\d+)$/);
        if (!m || items.some((x) => x.sourceExamId === e.sourceExamId)) continue;
        items.push({
          sourceExamId: e.sourceExamId,
          study4Id: Number(m[1]),
          title: e.title || null,
          url: typeof e.url === 'string' && e.url.startsWith('https://') ? e.url : null,
          status: 'queued'
        });
      }
      if (items.length === 0) {
        const err = new Error('Không có mã đề hợp lệ (dạng study4-<số>)');
        err.code = 'INVALID';
        throw err;
      }
      const job = { id: crypto.randomUUID(), status: 'queued', createdAt: new Date(now()).toISOString(), items };
      jobs.set(job.id, job);
      activeId = job.id;
      job.promise = run(job);
      return publicJob(job);
    },

    get(id) {
      const job = jobs.get(id);
      return job ? publicJob(job) : null;
    },

    getHtml(id, sourceExamId) {
      const item = jobs.get(id)?.items.find((i) => i.sourceExamId === sourceExamId);
      return item?.html ? { ...item.html, resultUrl: item.resultUrl } : null;
    },

    cancel(id) {
      const job = jobs.get(id);
      if (!job) return null;
      if (!job.finishedAt) {
        job.cancelRequested = true;
        job.wake?.();
      }
      return publicJob(job);
    },

    activeJobId: () => activeId,
    /** chỉ dùng trong test */
    _wait: (id) => jobs.get(id)?.promise
  };
};

module.exports = { createJobQueue };
