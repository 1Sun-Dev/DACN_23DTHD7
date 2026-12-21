const express = require('express');
const router = express.Router();

const courseController = require('../controllers/courseController');
const { verifyToken, optionalAuth, authorizeRoles } = require('../middlewares/authMiddleware');
const { uploadThumbnail } = require('../middlewares/uploadMiddleware');

// 1. Lấy danh sách khóa học có tìm kiếm, lọc và phân trang (WBS 3.2, 3.8, 3.9, 3.10)
router.get('/', optionalAuth, courseController.getAllCourses);

// 2. Lấy danh sách khóa học của học viên hiện tại (WBS 3.11)
router.get('/my-courses', verifyToken, courseController.getMyCourses);

// 3. Xóa nhiều khóa học (WBS 3.7)
router.post('/bulk-delete', verifyToken, authorizeRoles('Admin', 'Teacher'), courseController.bulkDeleteCourses);

// 4. Lấy chi tiết 1 khóa học kèm topics và bài giảng (WBS 3.3)
router.get('/:id', optionalAuth, courseController.getCourseDetails);

// 5. Thêm mới khóa học kèm upload thumbnail (Chỉ Admin / Teacher) (WBS 3.4)
router.post(
  '/',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  uploadThumbnail.single('thumbnail'),
  courseController.createCourse
);

// 6. Chỉnh sửa thông tin khóa học (Chỉ Admin / Teacher) (WBS 3.5)
router.put(
  '/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  uploadThumbnail.single('thumbnail'),
  courseController.updateCourse
);

// 7. Xóa 1 khóa học (Chỉ Admin / Teacher) (WBS 3.6)
router.delete('/:id', verifyToken, authorizeRoles('Admin', 'Teacher'), courseController.deleteCourse);

// 8. Phân công giáo viên phụ trách khóa học (Chỉ Admin)
router.post('/:id/teachers', verifyToken, authorizeRoles('Admin'), courseController.assignTeacher);
router.delete('/:id/teachers/:teacherId', verifyToken, authorizeRoles('Admin'), courseController.unassignTeacher);

// 9. Đăng ký ghi danh khóa học (Học viên) (WBS 3.11)
router.post('/:id/enroll', verifyToken, courseController.enrollCourse);

module.exports = router;
