const crypto = require('crypto');
const aiTrainingModel = require('../models/aiTrainingModel');
const kaggleService = require('./kaggleService');
const { toTrainingRecord, TRAINING_TOPICS, CEFR_LEVELS } = require('../utils/aiTrainingDataset');

const TOKEN_TTL_HOURS = 24;
const FINAL_STATUSES = new Set(['succeeded', 'failed']);
const REPORTABLE_STATUSES = new Set(['running', 'succeeded', 'failed']);

const httpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

/** So sánh token với hash đã lưu (chống timing attack). */
const tokenMatches = (token, storedHash) => {
  if (!token || !storedHash) return false;
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(String(storedHash), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

/**
 * Chuẩn hóa toàn bộ câu Part 5 đã duyệt thành bản ghi huấn luyện + thống kê.
 */
const buildDataset = async () => {
  const questions = await aiTrainingModel.getApprovedPart5Questions();
  const records = [];
  const skipped = {};
  for (const q of questions) {
    const { record, error } = toTrainingRecord(q);
    if (error) {
      skipped[error] = (skipped[error] || 0) + 1;
    } else {
      records.push(record);
    }
  }
  const count = (key) =>
    records.reduce((acc, r) => {
      acc[r[key]] = (acc[r[key]] || 0) + 1;
      return acc;
    }, {});
  return {
    records,
    stats: {
      total_questions: questions.length,
      usable: records.length,
      skipped,
      by_topic: count('topic'),
      by_level: count('cefr_level'),
      by_source: count('source')
    }
  };
};

const sanitizeMetrics = (metrics) => {
  if (metrics === undefined) return undefined;
  if (metrics === null || typeof metrics !== 'object' || Array.isArray(metrics)) {
    throw httpError('metrics phải là object JSON', 400);
  }
  if (JSON.stringify(metrics).length > 50000) throw httpError('metrics quá lớn (tối đa 50 KB)', 400);
  return metrics;
};

const aiTrainingService = {
  hashToken,
  tokenMatches,
  buildDataset,

  async getDatasetStats() {
    const { stats } = await buildDataset();
    return { ...stats, topics: TRAINING_TOPICS, levels: CEFR_LEVELS };
  },

  async listRuns() {
    return aiTrainingModel.listRuns({ limit: 30 });
  },

  /**
   * Tạo lượt train mới.
   * - mode 'kaggle': backend tự đẩy notebook lên Kaggle và chạy.
   * - mode 'manual': trả token + cấu hình để admin dán vào notebook trên Kaggle rồi tự bấm chạy.
   */
  async startRun({ userId, mode = 'kaggle', publicApiBase }) {
    if (!['kaggle', 'manual'].includes(mode)) throw httpError("mode phải là 'kaggle' hoặc 'manual'", 400);
    if (mode === 'kaggle' && !kaggleService.isConfigured()) {
      throw httpError(
        'Chưa cấu hình Kaggle (KAGGLE_USERNAME + KAGGLE_KEY hoặc KAGGLE_API_TOKEN). Dùng chế độ thủ công hoặc bổ sung biến môi trường.',
        400
      );
    }
    const active = await aiTrainingModel.findActiveRun();
    if (active) throw httpError(`Đang có lượt train #${active.id} (${active.status}). Hãy chờ lượt đó kết thúc.`, 409);

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + TOKEN_TTL_HOURS * 3600 * 1000);
    const runId = await aiTrainingModel.createRun({
      triggerMode: mode,
      tokenHash: hashToken(token),
      tokenExpiresAt: expiresAt,
      createdBy: userId
    });

    const config = {
      API_BASE: publicApiBase,
      RUN_ID: String(runId),
      RUN_TOKEN: token,
      HF_REPO_ID: process.env.HF_REPO_ID || ''
    };

    if (mode === 'kaggle') {
      try {
        const pushed = await kaggleService.pushAndRun(kaggleService.buildNotebookText(config));
        await aiTrainingModel.updateRun(runId, {
          kaggle_kernel: pushed.kernel,
          kaggle_version: pushed.version,
          kaggle_url: pushed.url,
          message: 'Đã gửi notebook lên Kaggle, đang chờ GPU'
        });
      } catch (err) {
        await aiTrainingModel.updateRun(runId, {
          status: 'failed',
          stage: 'kaggle_push',
          message: err.message,
          finished_at: new Date()
        });
        throw err;
      }
      return { run: await aiTrainingModel.findRunById(runId) };
    }

    // Thủ công: chỉ trả token 1 lần, DB chỉ giữ hash
    return { run: await aiTrainingModel.findRunById(runId), notebookConfig: config };
  },

  /**
   * Đọc lại run; nếu chạy trên Kaggle mà notebook chết giữa chừng (không kịp báo lỗi) thì đánh dấu failed.
   */
  async getRun(id, { refresh = false } = {}) {
    const run = await aiTrainingModel.findRunById(id);
    if (!run) throw httpError('Không tìm thấy lượt train', 404);

    if (refresh && run.trigger_mode === 'kaggle' && !FINAL_STATUSES.has(run.status) && kaggleService.isConfigured()) {
      try {
        const { status, failureMessage } = await kaggleService.getStatus();
        const dead = ['error', 'cancelacknowledged', 'cancelrequested'].includes(status);
        const endedSilently = status === 'complete';
        if (dead || endedSilently) {
          await aiTrainingModel.updateRun(id, {
            status: 'failed',
            message: dead
              ? `Kaggle báo lỗi: ${failureMessage || status}`
              : 'Notebook đã kết thúc nhưng không gửi kết quả về web',
            finished_at: new Date()
          });
          return aiTrainingModel.findRunById(id);
        }
        return { ...run, kaggle_status: status };
      } catch (err) {
        return { ...run, kaggle_status_error: err.message };
      }
    }
    return run;
  },

  /** Notebook lấy dữ liệu huấn luyện; đánh dấu run đang chạy. */
  async getDatasetForRun(run) {
    const { records, stats } = await buildDataset();
    await aiTrainingModel.updateRun(run.id, {
      status: 'running',
      stage: run.stage === 'queued' ? 'fetch_data' : undefined,
      dataset_count: records.length,
      started_at: run.started_at ? undefined : new Date()
    });
    return { run_id: run.id, topics: TRAINING_TOPICS, levels: CEFR_LEVELS, stats, records };
  },

  /** Notebook báo tiến độ / kết quả. */
  async reportStatus(run, body = {}) {
    const status = body.status || 'running';
    if (!REPORTABLE_STATUSES.has(status)) {
      throw httpError("status phải là 'running', 'succeeded' hoặc 'failed'", 400);
    }
    const modelUrl = body.model_url === undefined ? undefined : body.model_url || null;
    if (modelUrl && (!/^https:\/\//i.test(modelUrl) || modelUrl.length > 500)) {
      throw httpError('model_url phải là URL https (tối đa 500 ký tự)', 400);
    }
    // succeeded mà không có model_url vẫn hợp lệ: khi đó tải GGUF thủ công từ tab Output của Kaggle

    await aiTrainingModel.updateRun(run.id, {
      status,
      stage: body.stage === undefined ? undefined : String(body.stage).slice(0, 100),
      message: body.message === undefined ? undefined : String(body.message).slice(0, 5000),
      metrics: sanitizeMetrics(body.metrics),
      model_url: modelUrl,
      started_at: run.started_at ? undefined : new Date(),
      finished_at: FINAL_STATUSES.has(status) ? new Date() : undefined
    });
    return aiTrainingModel.findRunById(run.id);
  },

  FINAL_STATUSES
};

module.exports = aiTrainingService;
