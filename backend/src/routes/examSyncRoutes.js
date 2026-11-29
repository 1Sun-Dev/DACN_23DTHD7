const express = require('express');
const router = express.Router();
const examSyncController = require('../controllers/examSyncController');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');

// Kích hoạt kiểm tra & tải đề thi thủ công (Admin, Teacher)
router.post(
  '/trigger',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  examSyncController.triggerSync
);

// Lấy lịch sử các lần kiểm tra & đồng bộ đề thi (Admin, Teacher)
router.get(
  '/logs',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  examSyncController.getLogs
);

module.exports = router;
