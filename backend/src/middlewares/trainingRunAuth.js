const aiTrainingModel = require('../models/aiTrainingModel');
const aiTrainingService = require('../services/aiTrainingService');

/**
 * Xác thực notebook Kaggle bằng token riêng của từng lượt train:
 *   Authorization: Bearer <RUN_TOKEN>
 * Token chỉ dùng được cho đúng run :id, trước khi hết hạn và trước khi run kết thúc.
 */
const verifyTrainingRunToken = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const runId = Number(req.params.id);
    const deny = (status, message) => res.status(status).json({ success: false, message });

    if (!token || !Number.isInteger(runId) || runId <= 0) return deny(401, 'Thiếu token của lượt train');

    const run = await aiTrainingModel.findRunWithToken(runId);
    if (!run || !aiTrainingService.tokenMatches(token, run.token_hash)) {
      return deny(401, 'Token lượt train không hợp lệ');
    }
    if (new Date(run.token_expires_at) < new Date()) return deny(401, 'Token lượt train đã hết hạn');
    if (aiTrainingService.FINAL_STATUSES.has(run.status)) {
      return deny(409, `Lượt train #${run.id} đã kết thúc (${run.status})`);
    }

    delete run.token_hash;
    req.trainingRun = run;
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = { verifyTrainingRunToken };
