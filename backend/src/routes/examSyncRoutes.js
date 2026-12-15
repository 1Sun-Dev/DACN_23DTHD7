const express = require('express');
const router = express.Router();
const examSyncController = require('../controllers/examSyncController');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');
const { uploadStudy4Html } = require('../middlewares/uploadMiddleware');

// Toàn bộ chức năng đồng bộ đề thi dành cho Admin & Teacher
router.use(verifyToken, authorizeRoles('Admin', 'Teacher'));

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

// Lịch sử
router.get('/logs', examSyncController.getLogs);

// Quản lý đề đồng bộ (nháp / xuất bản / thay đổi nguồn)
router.get('/exams', examSyncController.listSyncedExams);
router.get('/exams/:id', examSyncController.getSyncedExam);
router.post('/exams/:id/publish', examSyncController.publishSyncedExam);
router.post('/exams/:id/unpublish', examSyncController.unpublishSyncedExam);
router.post('/exams/:id/dismiss-change', examSyncController.dismissSourceChange);
router.delete('/exams/:id', examSyncController.deleteSyncedExam);

module.exports = router;
