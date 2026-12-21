const examSyncService = require('../services/examSyncService');

/**
 * Đồng bộ đề thi tự động theo chu kỳ: cứ EXAM_SYNC_INTERVAL_MINUTES phút lại đọc feed
 * (EXAM_SOURCE_URL) và nhập đề mới / đánh dấu đề đổi nội dung. Mỗi lượt ghi 1 dòng exam_sync_logs
 * (trigger_type = feed, triggered_by = NULL → hiển thị "Tự động").
 *
 * Để trống hoặc 0 = tắt. Tối thiểu 5 phút. Lưu ý: Render gói Free ngủ khi không có truy cập,
 * nên lịch chỉ chạy lúc server thức – dùng thêm webhook (POST /api/exam-sync/webhook) nếu cần.
 */
const MIN_INTERVAL_MINUTES = 5;
const FIRST_RUN_DELAY_MS = 60 * 1000;

const state = {
  enabled: false,
  intervalMinutes: 0,
  running: false,
  lastRunAt: null,
  lastTrigger: null,
  lastStatus: null,
  lastMessage: null,
  nextRunAt: null
};
let timer = null;

const readIntervalMinutes = () => {
  const n = Number.parseInt(process.env.EXAM_SYNC_INTERVAL_MINUTES || '0', 10);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(n, MIN_INTERVAL_MINUTES);
};

/**
 * Chạy 1 lượt đồng bộ từ feed. Không chạy chồng: nếu lượt trước chưa xong thì bỏ qua.
 * @param {'schedule'|'webhook'} trigger
 */
const runOnce = async (trigger = 'schedule') => {
  if (state.running) return { skipped: true, reason: 'Lượt đồng bộ trước vẫn đang chạy' };
  state.running = true;
  try {
    const result = await examSyncService.checkAndSyncExams({ triggeredBy: null });
    state.lastStatus = result.status;
    state.lastMessage = result.error || `${result.newExamsCount || 0} đề mới, ${result.changedCount || 0} đề đổi nội dung`;
    console.log(`🔄 [ExamSync:${trigger}] ${result.status} – ${state.lastMessage}`);
    return result;
  } catch (err) {
    state.lastStatus = 'FAILED';
    state.lastMessage = err.message;
    console.error(`❌ [ExamSync:${trigger}]`, err.message);
    return { status: 'FAILED', error: err.message };
  } finally {
    state.running = false;
    state.lastRunAt = new Date();
    state.lastTrigger = trigger;
  }
};

const scheduleNext = (delayMs) => {
  state.nextRunAt = new Date(Date.now() + delayMs);
  timer = setTimeout(async () => {
    await runOnce('schedule');
    scheduleNext(state.intervalMinutes * 60 * 1000);
  }, delayMs);
  timer.unref?.();
};

const start = () => {
  stop();
  state.intervalMinutes = readIntervalMinutes();
  state.enabled = state.intervalMinutes > 0;
  if (!state.enabled) return false;
  scheduleNext(FIRST_RUN_DELAY_MS);
  console.log(`⏰ [ExamSync] Tự động đồng bộ đề mỗi ${state.intervalMinutes} phút`);
  return true;
};

const stop = () => {
  if (timer) clearTimeout(timer);
  timer = null;
  state.nextRunAt = null;
};

const getStatus = () => ({ ...state });

module.exports = { start, stop, runOnce, getStatus };
