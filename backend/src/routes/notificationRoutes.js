const express = require('express');
const router = express.Router();

const notificationController = require('../controllers/notificationController');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');

// 1. Nhắc nhở học tập (Khai báo trước :id để tránh xung đột routing)
router.get('/reminder', verifyToken, notificationController.getStudyReminder);
router.post('/reminder', verifyToken, notificationController.upsertStudyReminder);
router.post('/reminder/test-send', verifyToken, notificationController.sendTestReminder);

// 2. Thao tác hàng loạt trên thông báo (Khai báo trước :id)
router.put('/read-all', verifyToken, notificationController.markAllAsRead);
router.post(
  '/bulk-delete',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  notificationController.bulkDeleteNotifications
);

// 3. Lấy danh sách thông báo (WBS 11.2)
router.get('/', verifyToken, notificationController.getNotifications);

// 4. Tạo thông báo mới (WBS 11.3.3)
router.post(
  '/',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  notificationController.createNotification
);

// 5. Sao chép nội dung từ bài thông báo cũ (WBS 11.3.4)
router.post(
  '/:id/clone',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  notificationController.cloneNotification
);

// 6. Đánh dấu 1 thông báo là đã đọc (WBS 11.2)
router.put('/:id/read', verifyToken, notificationController.markAsRead);

// 7. Chỉnh sửa 1 thông báo (WBS 11.4)
router.put(
  '/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  notificationController.updateNotification
);

// 8. Xóa 1 thông báo (WBS 11.5)
router.delete(
  '/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  notificationController.deleteNotification
);

module.exports = router;
