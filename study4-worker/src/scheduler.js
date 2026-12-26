/**
 * Lịch tự chạy mỗi ngày (CRAWL_DAILY_AT, giờ máy này): gọi webhook của backend để backend tự chọn đề mới
 * và tạo job. Request này cũng đánh thức backend nếu Render đang ngủ.
 */
const RETRIES = 4;
const RETRY_DELAY_MS = 30000;

const msUntil = (hhmm, now = new Date()) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const next = new Date(now);
  next.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next - now;
};

const callWebhook = async ({ url, secret, limit, fetchImpl = fetch, log = console }) => {
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': secret },
        body: JSON.stringify({ event: 'crawl.request', limit }),
        signal: AbortSignal.timeout(90000)
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        log.log(`📅 [Lịch] Backend nhận yêu cầu: ${body.message || res.status}`);
        return { ok: true, body };
      }
      log.warn(`📅 [Lịch] Backend trả ${res.status}: ${body.message || ''}`);
      if (res.status < 500) return { ok: false, status: res.status, body };
    } catch (err) {
      log.warn(`📅 [Lịch] Lần ${attempt}/${RETRIES} không gọi được backend (có thể đang khởi động): ${err.message}`);
    }
    if (attempt < RETRIES) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
  }
  return { ok: false };
};

const startScheduler = ({ dailyAt, limit, url, secret, log = console }) => {
  const state = { enabled: false, nextRunAt: null, lastRunAt: null, lastResult: null };
  if (!url || !secret || !limit) {
    log.log('📅 [Lịch] Tắt (thiếu BACKEND_WEBHOOK_URL / EXAM_SYNC_WEBHOOK_SECRET hoặc CRAWL_DAILY_LIMIT=0)');
    return state;
  }
  const delay = msUntil(dailyAt);
  if (delay == null) {
    log.warn(`📅 [Lịch] CRAWL_DAILY_AT="${dailyAt}" sai định dạng HH:MM, lịch bị tắt`);
    return state;
  }
  state.enabled = true;
  const schedule = (ms) => {
    state.nextRunAt = new Date(Date.now() + ms).toISOString();
    const t = setTimeout(async () => {
      state.lastRunAt = new Date().toISOString();
      const r = await callWebhook({ url, secret, limit, log });
      state.lastResult = r.ok ? 'ok' : 'failed';
      schedule(msUntil(dailyAt));
    }, ms);
    t.unref?.();
  };
  schedule(delay);
  log.log(`📅 [Lịch] Mỗi ngày lúc ${dailyAt}, tối đa ${limit} đề mới (lần tới: ${state.nextRunAt})`);
  return state;
};

module.exports = { msUntil, callWebhook, startScheduler };
