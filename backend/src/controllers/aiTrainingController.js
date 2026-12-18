const aiTrainingService = require('../services/aiTrainingService');
const kaggleService = require('../services/kaggleService');

/** URL công khai của backend mà Kaggle gọi tới (vd. https://xxx.onrender.com). */
const publicApiBase = (req) => {
  if (process.env.AI_TRAINING_PUBLIC_API_URL) return process.env.AI_TRAINING_PUBLIC_API_URL.replace(/\/+$/, '');
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0].trim();
  return `${proto}://${req.get('host')}`;
};

const aiTrainingController = {
  /** GET /api/ai-training/dataset/stats – thống kê dữ liệu sẽ dùng để train (Admin) */
  async getDatasetStats(req, res, next) {
    try {
      const stats = await aiTrainingService.getDatasetStats();
      return res.json({
        success: true,
        data: { ...stats, kaggle_configured: kaggleService.isConfigured(), kaggle_kernel: kaggleService.getConfig().slug || null }
      });
    } catch (err) {
      return next(err);
    }
  },

  /** GET /api/ai-training/runs (Admin) */
  async listRuns(req, res, next) {
    try {
      return res.json({ success: true, data: await aiTrainingService.listRuns() });
    } catch (err) {
      return next(err);
    }
  },

  /** GET /api/ai-training/runs/:id?refresh=1 (Admin) */
  async getRun(req, res, next) {
    try {
      const run = await aiTrainingService.getRun(Number(req.params.id), { refresh: req.query.refresh === '1' });
      return res.json({ success: true, data: run });
    } catch (err) {
      return next(err);
    }
  },

  /** POST /api/ai-training/runs { mode: 'kaggle' | 'manual' } (Admin) */
  async startRun(req, res, next) {
    try {
      const result = await aiTrainingService.startRun({
        userId: req.user?.userId,
        mode: req.body?.mode || 'kaggle',
        publicApiBase: publicApiBase(req)
      });
      return res.status(201).json({
        success: true,
        message:
          result.run.trigger_mode === 'kaggle'
            ? `Đã tạo lượt train #${result.run.id} và gửi notebook lên Kaggle`
            : `Đã tạo lượt train #${result.run.id}. Dán cấu hình vào notebook trên Kaggle rồi bấm chạy.`,
        data: result
      });
    } catch (err) {
      return next(err);
    }
  },

  /** GET /api/ai-training/runs/:id/dataset (notebook, Bearer RUN_TOKEN) */
  async getDataset(req, res, next) {
    try {
      return res.json({ success: true, data: await aiTrainingService.getDatasetForRun(req.trainingRun) });
    } catch (err) {
      return next(err);
    }
  },

  /** PATCH /api/ai-training/runs/:id/status (notebook, Bearer RUN_TOKEN) */
  async reportStatus(req, res, next) {
    try {
      const run = await aiTrainingService.reportStatus(req.trainingRun, req.body || {});
      return res.json({ success: true, data: run });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = aiTrainingController;
