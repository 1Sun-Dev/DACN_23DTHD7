const express = require('express');
const router = express.Router();
const examSyncController = require('../controllers/examSyncController');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');
const { uploadStudy4Html } = require('../middlewares/uploadMiddleware');

// Nguồn đề gọi khi có cập nhật – xác thực bằng khóa bí mật, không dùng tài khoản người dùng
router.post('/webhook', examSyncController.webhook);

// Đồng bộ đề thi do Quản trị viên phụ trách (Giáo viên chỉ làm phần giảng dạy)
router.use(verifyToken, authorizeRoles('Admin'));

// Chặn id không phải số nguyên dương trước khi vào controller
router.param('id', (req, res, next, id) => {
  if (!/^\d+$/.test(id)) {
    return res.status(400).json({ success: false, message: 'ID đề thi không hợp lệ' });
  }
  return next();
});

// Nhập đề
router.post('/trigger', examSyncController.triggerSync); // feed JSON từ EXAM_SOURCE_URL
router.post('/import', examSyncController.importFeed); // body = ExamFeed JSON
router.post('/upload', uploadStudy4Html, examSyncController.uploadStudy4); // HTML study4 (details + result)

// Lịch sử + trạng thái đồng bộ tự động
router.get('/logs', examSyncController.getLogs);

// Study4 Worker: tự động lấy đề (docs/plans/study4-auto-sync-api.md)
router.get('/crawler/health', examSyncController.crawlerHealth);
router.get('/crawler/catalog', examSyncController.crawlerCatalog);
router.get('/crawler/jobs', examSyncController.crawlerListJobs);
router.post('/crawler/jobs', examSyncController.crawlerStartJob);
router.get('/crawler/jobs/:id', examSyncController.crawlerGetJob);
router.post('/crawler/jobs/:id/cancel', examSyncController.crawlerCancelJob);
router.get('/schedule', examSyncController.getSchedule);

// Quản lý đề đồng bộ (nháp / xuất bản / thay đổi nguồn)
router.get('/exams', examSyncController.listSyncedExams);
router.get('/exams/:id', examSyncController.getSyncedExam);
router.post('/exams/:id/publish', examSyncController.publishSyncedExam);
router.post('/exams/:id/unpublish', examSyncController.unpublishSyncedExam);
router.post('/exams/:id/dismiss-change', examSyncController.dismissSourceChange);
router.delete('/exams/:id', examSyncController.deleteSyncedExam);

module.exports = router;
