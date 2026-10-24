const express = require('express');
const router = express.Router();
const examController = require('../controllers/examController');
const { verifyToken, optionalAuth, authorizeRoles } = require('../middlewares/authMiddleware');

// 1. Lấy danh sách đề thi (WBS 7.2)
router.get('/', optionalAuth, examController.getExams);

// 2. Lịch sử làm bài thi của học viên (WBS 7.8) - Khai báo trước :id
router.get('/my-history', verifyToken, examController.getMyHistory);

// 3. Ngân hàng câu hỏi (Xem và Thêm câu hỏi) - Khai báo trước :id
router.get(
  '/questions',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  examController.getQuestions
);
router.post(
  '/questions',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  examController.createQuestion
);

// 4. Nộp bài và Tự động chấm điểm (WBS 7.6.4, 7.7) - Khai báo trước :id
router.post('/attempts/:attemptId/submit', verifyToken, examController.submitExamAttempt);

// 5. Xem lại chi tiết đáp án và giải thích bài thi (WBS 7.8) - Khai báo trước :id
router.get('/attempts/:attemptId/review', verifyToken, examController.getAttemptReview);

// 6. Chi tiết 1 đề thi
router.get('/:id', optionalAuth, examController.getExamDetails);

// 7. Tạo mới 1 đề thi (Role Admin, Teacher) (WBS 7.3)
router.post(
  '/',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  examController.createExam
);

// 8. Chỉnh sửa đề thi (WBS 7.4)
router.put(
  '/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  examController.updateExam
);

// 9. Xóa đề thi (WBS 7.5)
router.delete(
  '/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  examController.deleteExam
);

// 10. Bắt đầu lượt làm bài thi mới (WBS 7.6)
router.post('/:id/start', verifyToken, examController.startExamAttempt);

module.exports = router;
