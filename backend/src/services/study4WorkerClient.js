const axios = require('axios');

/**
 * Gọi Study4 Worker chạy trên máy cá nhân (qua tunnel ngrok), giống cách gọi Ollama.
 * STUDY4_WORKER_URL  vd https://outward-brisket-wifi.ngrok-free.dev
 * STUDY4_WORKER_TOKEN giống hệt token trong study4-worker/.env (≥ 32 ký tự)
 */
const isConfigured = () =>
  Boolean((process.env.STUDY4_WORKER_URL || '').trim() && (process.env.STUDY4_WORKER_TOKEN || '').trim().length >= 32);

const baseUrl = () => (process.env.STUDY4_WORKER_URL || '').trim().replace(/\/+$/, '');

let instance = null;
let instanceKey = null;
const http = () => {
  const key = `${baseUrl()}|${process.env.STUDY4_WORKER_TOKEN}`;
  if (!instance || instanceKey !== key) {
    instance = axios.create({
      baseURL: baseUrl(),
      timeout: 30000,
      headers: {
        Authorization: `Bearer ${(process.env.STUDY4_WORKER_TOKEN || '').trim()}`,
        'ngrok-skip-browser-warning': '1'
      },
      maxContentLength: 60 * 1024 * 1024
    });
    instanceKey = key;
  }
  return instance;
};

/** Lỗi gọn, tiếng Việt, không lộ token */
const toError = (err) => {
  const status = err.response?.status;
  const body = err.response?.data;
  let message;
  if (status === 401) message = 'Sai STUDY4_WORKER_TOKEN (worker từ chối)';
  else if (status) message = body?.message || `Worker trả HTTP ${status}`;
  else if (err.code === 'ECONNABORTED') message = 'Worker không trả lời kịp (timeout)';
  else message = `Không kết nối được worker (${baseUrl() || 'chưa cấu hình'}): ${err.code || err.message}`;
  const e = new Error(message);
  e.statusCode = status === 409 ? 409 : 502;
  e.workerCode = body?.code || (status ? null : 'OFFLINE');
  return e;
};

const notConfigured = () => {
  const e = new Error('Chưa cấu hình STUDY4_WORKER_URL / STUDY4_WORKER_TOKEN trên backend');
  e.statusCode = 503;
  e.workerCode = 'NOT_CONFIGURED';
  return e;
};

const call = async (fn) => {
  if (!isConfigured()) throw notConfigured();
  try {
    const res = await fn(http());
    return res.data?.data;
  } catch (err) {
    throw toError(err);
  }
};

module.exports = {
  isConfigured,
  baseUrl,
  health: (refresh = false) => call((h) => h.get('/health', { params: refresh ? { refresh: 1 } : {}, timeout: 60000 })),
  catalog: (refresh = false) => call((h) => h.get('/catalog', { params: refresh ? { refresh: 1 } : {}, timeout: 90000 })),
  createJob: (exams) => call((h) => h.post('/jobs', { exams })),
  getJob: (id) => call((h) => h.get(`/jobs/${encodeURIComponent(id)}`)),
  getExamHtml: (id, sourceExamId) =>
    call((h) => h.get(`/jobs/${encodeURIComponent(id)}/exams/${encodeURIComponent(sourceExamId)}`, { timeout: 120000 })),
  cancelJob: (id) => call((h) => h.post(`/jobs/${encodeURIComponent(id)}/cancel`))
};
