const express = require('express');
const router = express.Router();
const gradeController = require('../controllers/gradeController');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');

// 1. Xem điểm và nhận xét của 1 bài nộp (WBS 9.2) - Khai báo trước :id
router.get('/submission/:submissionId', verifyToken, gradeController.getGradeBySubmission);

// 2. Điểm trung bình của các học viên (WBS 9.9) - Khai báo trước :id
router.get(
  '/averages',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  gradeController.getAllLearnersAverages
);

// 3. Điểm trung bình của 1 học viên cụ thể (WBS 9.8) - Khai báo trước :id
router.get('/averages/:userId', verifyToken, gradeController.getLearnerAverages);

// 4. Thống kê tiến độ học tập 4 kỹ năng & Streak (WBS 9.10) - Khai báo trước :id
router.get('/progress-stats/:userId', verifyToken, gradeController.getProgressStats);

// 5. Cấp chứng chỉ hoàn thành khóa học (WBS 9.11) - Khai báo trước :id
router.post('/certificates/issue', verifyToken, gradeController.issueCertificate);

// 6. Cập nhật điểm hàng loạt (WBS 9.6) - Khai báo trước :id
router.put(
  '/bulk-update',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  gradeController.bulkUpdateGrades
);

// 7. Lấy danh sách điểm nhiều bài nộp (WBS 9.3)
router.get('/', verifyToken, gradeController.getGrades);

// 8. Giảng viên chấm điểm 1 bài nộp (WBS 9.4)
router.post(
  '/',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  gradeController.gradeSubmission
);

// 9. Sửa điểm 1 bài nộp (WBS 9.5)
router.put(
  '/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  gradeController.updateGrade
);

// 10. Xóa điểm 1 bài nộp (WBS 9.7)
router.delete(
  '/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  gradeController.deleteGrade
);

module.exports = router;
