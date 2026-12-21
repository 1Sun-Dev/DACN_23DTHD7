const fs = require('fs');
const courseService = require('../services/courseService');
const { actorOf } = require('../services/courseAccessService');

/** Bị từ chối thì xóa ảnh vừa được multer lưu, tránh rác trong uploads/ */
const discardUpload = (req) => {
  if (req.file?.path) fs.promises.unlink(req.file.path).catch(() => {});
};

/**
 * Lấy danh sách khóa học (WBS 3.2, 3.8, 3.9, 3.10)
 * Method: GET /api/courses
 */
const getAllCourses = async (req, res, next) => {
  try {
    const { keyword, level, page, limit, includeUnpublished, mine } = req.query;

    // Chỉ Admin và Teacher mới được xem khóa học chưa xuất bản (nếu yêu cầu)
    const isAdminOrTeacher = req.user && ['Admin', 'Teacher'].includes(req.user.role);
    const shouldIncludeUnpublished = isAdminOrTeacher && (includeUnpublished === 'true' || includeUnpublished === true);

    const result = await courseService.getCourses({
      keyword,
      level,
      page,
      limit,
      includeUnpublished: shouldIncludeUnpublished,
      mine: mine === 'true'
    }, actorOf(req.user));

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách khóa học thành công',
      data: result.courses,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Lấy chi tiết 1 khóa học kèm topics và lessons (WBS 3.3)
 * Method: GET /api/courses/:id
 */
const getCourseDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user ? (req.user.userId || req.user.id) : null;

    const course = await courseService.getCourseById(id, userId, actorOf(req.user));

    return res.status(200).json({
      success: true,
      message: 'Lấy chi tiết khóa học thành công',
      data: course
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Thêm một khóa học mới kèm upload ảnh bìa (WBS 3.4)
 * Method: POST /api/courses
 */
const createCourse = async (req, res, next) => {
  try {
    const { title, description, level, isPublished } = req.body;
    const file = req.file;

    const newCourse = await courseService.createCourse(
      { title, description, level, isPublished },
      file,
      actorOf(req.user)
    );

    return res.status(201).json({
      success: true,
      message: 'Tạo khóa học mới thành công!',
      data: newCourse
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Chỉnh sửa khóa học và cập nhật ảnh bìa (WBS 3.5)
 * Method: PUT /api/courses/:id
 */
const updateCourse = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    const file = req.file;

    const updatedCourse = await courseService.updateCourse(id, updateData, file, actorOf(req.user));

    return res.status(200).json({
      success: true,
      message: 'Cập nhật khóa học thành công!',
      data: updatedCourse
    });
  } catch (error) {
    discardUpload(req);
    next(error);
  }
};

/**
 * Xóa 1 khóa học (WBS 3.6)
 * Method: DELETE /api/courses/:id
 */
const deleteCourse = async (req, res, next) => {
  try {
    const { id } = req.params;
    await courseService.deleteCourse(id, actorOf(req.user));

    return res.status(200).json({
      success: true,
      message: 'Xóa khóa học thành công!'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Xóa nhiều khóa học theo mảng ID (WBS 3.7)
 * Method: POST /api/courses/bulk-delete
 */
const bulkDeleteCourses = async (req, res, next) => {
  try {
    const { ids } = req.body;
    const result = await courseService.bulkDeleteCourses(ids, actorOf(req.user));

    return res.status(200).json({
      success: true,
      message: `Đã xóa thành công ${result.deletedCount} khóa học!`,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Học viên đăng ký tham gia khóa học (WBS 3.11)
 * Method: POST /api/courses/:id/enroll
 */
const enrollCourse = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId || req.user.id;

    const enrollment = await courseService.enroll(userId, id);

    return res.status(201).json({
      success: true,
      message: 'Đăng ký tham gia khóa học thành công!',
      data: enrollment
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Lấy danh sách khóa học đã đăng ký của học viên (WBS 3.11)
 * Method: GET /api/courses/my-courses
 */
const getMyCourses = async (req, res, next) => {
  try {
    const userId = req.user.userId || req.user.id;
    const myCourses = await courseService.getMyCourses(userId);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách khóa học đã ghi danh thành công',
      data: myCourses
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin phân công giáo viên phụ trách khóa học
 * Method: POST /api/courses/:id/teachers  { teacherId }
 */
const assignTeacher = async (req, res, next) => {
  try {
    const data = await courseService.assignTeacher(req.params.id, req.body?.teacherId, actorOf(req.user));
    return res.status(201).json({ success: true, message: 'Đã phân công giáo viên phụ trách khóa học', data });
  } catch (error) {
    next(error);
  }
};

/**
 * Admin bỏ phân công giáo viên
 * Method: DELETE /api/courses/:id/teachers/:teacherId
 */
const unassignTeacher = async (req, res, next) => {
  try {
    const data = await courseService.unassignTeacher(req.params.id, req.params.teacherId);
    return res.status(200).json({ success: true, message: 'Đã bỏ phân công giáo viên', data });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  assignTeacher,
  unassignTeacher,
  getAllCourses,
  getCourseDetails,
  createCourse,
  updateCourse,
  deleteCourse,
  bulkDeleteCourses,
  enrollCourse,
  getMyCourses
};
