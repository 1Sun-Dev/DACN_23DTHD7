const express = require('express');
const router = express.Router();
const submissionController = require('../controllers/submissionController');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');
const { uploadSpeakingSubmission } = require('../middlewares/uploadMiddleware');

// 1. Lấy danh sách bài tập thực hành (Khai báo trước /:id)
router.get('/exercises', verifyToken, submissionController.getExercises);

// 2. Nộp bài viết Writing (WBS 8.3)
router.post('/writing', verifyToken, submissionController.submitWriting);

// 3. Nộp bài thu âm Speaking (WBS 8.4)
router.post(
  '/speaking',
  verifyToken,
  uploadSpeakingSubmission.single('audio'),
  submissionController.submitSpeaking
);

// 4. Lấy danh sách bài nộp có bộ lọc (WBS 8.2, 8.7)
router.get('/', verifyToken, submissionController.getSubmissions);

// 5. Chấm điểm bài nộp (Role: Admin, Teacher) (WBS 8.7) - Khai báo trước /:id
router.post(
  '/:id/grade',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  submissionController.gradeSubmission
);

// 6. Xem chi tiết 1 bài nộp
router.get('/:id', verifyToken, submissionController.getSubmissionDetails);

// 7. Chỉnh sửa bài nộp khi chưa chấm (WBS 8.5)
router.put(
  '/:id',
  verifyToken,
  uploadSpeakingSubmission.single('audio'),
  submissionController.updateSubmission
);

// 8. Xóa bài nộp (WBS 8.6)
router.delete('/:id', verifyToken, submissionController.deleteSubmission);

module.exports = router;
