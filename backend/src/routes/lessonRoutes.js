const express = require('express');
const router = express.Router();

const lessonController = require('../controllers/lessonController');
const { verifyToken, optionalAuth, authorizeRoles } = require('../middlewares/authMiddleware');
const { uploadLessonFiles } = require('../middlewares/uploadMiddleware');

// Cấu hình các trường file tải lên cho bài giảng (video, audio, tài liệu)
const lessonUploadFields = uploadLessonFiles.fields([
  { name: 'video', maxCount: 1 },
  { name: 'audio', maxCount: 1 },
  { name: 'attachment', maxCount: 1 }
]);

// 1. Lấy danh sách bài giảng theo khóa học (WBS 4.2)
router.get('/courses/:courseId/lessons', optionalAuth, lessonController.getLessonsByCourse);

// 2. Xóa nhiều bài giảng (WBS 4.7) - Khai báo trước :id
router.post(
  '/lessons/bulk-delete',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  lessonController.bulkDeleteLessons
);

// 3. Tải tài liệu đính kèm bài giảng (WBS 4.8) - Khai báo trước :id
router.get('/lessons/:id/download', lessonController.downloadAttachment);

// 4. Ghi chú bài giảng của học viên (WBS 4.9)
router.get('/lessons/:lessonId/notes', verifyToken, lessonController.getLessonNotes);
router.post('/lessons/:lessonId/notes', verifyToken, lessonController.createLessonNote);

// 5. Thao tác trên 1 ghi chú (Sửa / Xóa) (WBS 4.10, 4.11)
router.put('/notes/:id', verifyToken, lessonController.updateLessonNote);
router.delete('/notes/:id', verifyToken, lessonController.deleteLessonNote);

// 6. Chi tiết 1 bài giảng (WBS 4.3)
router.get('/lessons/:id', optionalAuth, lessonController.getLessonDetails);

// 7. Thêm mới 1 bài giảng kèm upload video/audio/attachment (WBS 4.4)
router.post(
  '/lessons',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  lessonUploadFields,
  lessonController.createLesson
);

// 8. Chỉnh sửa 1 bài giảng (WBS 4.5)
router.put(
  '/lessons/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  lessonUploadFields,
  lessonController.updateLesson
);

// 9. Xóa 1 bài giảng (WBS 4.6)
router.delete(
  '/lessons/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  lessonController.deleteLesson
);

module.exports = router;
