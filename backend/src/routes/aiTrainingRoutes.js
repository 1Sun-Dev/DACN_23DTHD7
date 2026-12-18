const express = require('express');
const router = express.Router();
const aiTrainingController = require('../controllers/aiTrainingController');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');
const { verifyTrainingRunToken } = require('../middlewares/trainingRunAuth');

// ---- Notebook Kaggle gọi (xác thực bằng token riêng của lượt train) ----
// Lấy dữ liệu huấn luyện: câu Part 5 đã duyệt, đã gán chủ đề + trình độ
router.get('/runs/:id/dataset', verifyTrainingRunToken, aiTrainingController.getDataset);
// Báo tiến độ / kết quả: { status, stage, message, metrics, model_url }
router.patch('/runs/:id/status', verifyTrainingRunToken, aiTrainingController.reportStatus);

// ---- Admin trên web ----
const adminOnly = [verifyToken, authorizeRoles('Admin')];
router.get('/dataset/stats', adminOnly, aiTrainingController.getDatasetStats);
router.get('/runs', adminOnly, aiTrainingController.listRuns);
router.post('/runs', adminOnly, aiTrainingController.startRun);
router.get('/runs/:id', adminOnly, aiTrainingController.getRun);

module.exports = router;
