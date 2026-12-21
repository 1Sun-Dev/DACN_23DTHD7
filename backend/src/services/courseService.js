const fs = require('fs');
const path = require('path');
const courseModel = require('../models/courseModel');
const courseTeacherModel = require('../models/courseTeacherModel');
const userModel = require('../models/userModel');
const access = require('./courseAccessService');

const VALID_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'TOEIC', 'IELTS'];

/**
 * Lấy danh sách khóa học có tìm kiếm, lọc và phân trang (WBS 3.2, 3.8, 3.9, 3.10)
 */
const getCourses = async (
  { keyword = '', level = '', page = 1, limit = 10, includeUnpublished = false, mine = false } = {},
  actor = null
) => {
  const result = await courseModel.findAll({
    keyword,
    level,
    page,
    limit,
    isPublishedOnly: !includeUnpublished,
    teacherId: mine && actor?.role === 'Teacher' ? actor.id : null
  });

  // Trang quản trị cần biết ai phụ trách và mình có được sửa không
  if (actor && ['Admin', 'Teacher'].includes(actor.role)) {
    result.courses = await attachTeachers(result.courses, actor);
  }
  return result;
};

/** Gắn danh sách giáo viên phụ trách + can_manage cho từng khóa học */
const attachTeachers = async (courses, actor) => {
  const ids = courses.map((c) => c.id);
  const teachersMap = await courseTeacherModel.listTeachersByCourseIds(ids);
  const manageable = await access.manageableCourseIds(actor);
  return courses.map((c) => ({
    ...c,
    teachers: teachersMap[c.id] || [],
    can_manage: manageable === null || manageable.includes(c.id)
  }));
};

/**
 * Lấy chi tiết 1 khóa học kèm danh sách chủ đề & bài giảng (WBS 3.3)
 */
const getCourseById = async (id, userId = null, actor = null) => {
  const courseId = parseInt(id, 10);
  if (isNaN(courseId) || courseId <= 0) {
    const error = new Error('ID khóa học không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const course = await courseModel.findCourseWithDetails(courseId);
  if (!course) {
    const error = new Error('Không tìm thấy khóa học');
    error.statusCode = 404;
    throw error;
  }

  let isEnrolled = false;
  let enrollment = null;

  if (userId) {
    enrollment = await courseModel.findEnrollment(userId, courseId);
    isEnrolled = !!enrollment;
  }

  const result = { ...course, is_enrolled: isEnrolled, enrollment };
  if (actor && ['Admin', 'Teacher'].includes(actor.role)) {
    const [withTeachers] = await attachTeachers([result], actor);
    return withTeachers;
  }
  return result;
};

/**
 * Thêm một khóa học mới (WBS 3.4)
 */
const createCourse = async ({ title, description, level, isPublished }, file, actor = null) => {
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    const error = new Error('Tiêu đề khóa học không được để trống');
    error.statusCode = 400;
    throw error;
  }

  const courseLevel = level ? level.toUpperCase() : 'A1';
  if (!VALID_LEVELS.includes(courseLevel)) {
    const error = new Error(`Trình độ '${level}' không hợp lệ. Cho phép: ${VALID_LEVELS.join(', ')}`);
    error.statusCode = 400;
    throw error;
  }

  const thumbnailUrl = file ? `/uploads/thumbnails/${file.filename}` : null;
  const isPub = isPublished === 'true' || isPublished === true || isPublished === 1;

  const course = await courseModel.create({
    title: title.trim(),
    description: description ? description.trim() : null,
    level: courseLevel,
    thumbnailUrl,
    isPublished: isPub
  });

  // Giáo viên tạo khóa học -> tự động phụ trách khóa đó
  if (actor?.role === 'Teacher' && course?.id) {
    await courseTeacherModel.addTeacher(course.id, actor.id, 'owner', actor.id);
  }
  return course;
};

/**
 * Cập nhật thông tin khóa học (WBS 3.5)
 */
const updateCourse = async (id, updateData, file, actor = null) => {
  const courseId = parseInt(id, 10);
  if (isNaN(courseId) || courseId <= 0) {
    const error = new Error('ID khóa học không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const existingCourse = await courseModel.findById(courseId);
  if (!existingCourse) {
    const error = new Error('Không tìm thấy khóa học để cập nhật');
    error.statusCode = 404;
    throw error;
  }
  await access.assertCanManageCourse(actor, courseId);

  const payload = {};

  if (updateData.title !== undefined) {
    if (!updateData.title || updateData.title.trim().length === 0) {
      const error = new Error('Tiêu đề khóa học không được để trống');
      error.statusCode = 400;
      throw error;
    }
    payload.title = updateData.title.trim();
  }

  if (updateData.description !== undefined) {
    payload.description = updateData.description ? updateData.description.trim() : null;
  }

  if (updateData.level !== undefined) {
    const lvl = updateData.level.toUpperCase();
    if (!VALID_LEVELS.includes(lvl)) {
      const error = new Error(`Trình độ '${updateData.level}' không hợp lệ.`);
      error.statusCode = 400;
      throw error;
    }
    payload.level = lvl;
  }

  if (updateData.isPublished !== undefined) {
    payload.isPublished = updateData.isPublished === 'true' || updateData.isPublished === true || updateData.isPublished === 1;
  }

  if (file) {
    payload.thumbnailUrl = `/uploads/thumbnails/${file.filename}`;

    // Xóa ảnh cũ nếu có
    if (existingCourse.thumbnail_url && existingCourse.thumbnail_url.startsWith('/uploads/')) {
      const oldFilePath = path.join(__dirname, '../../', existingCourse.thumbnail_url);
      if (fs.existsSync(oldFilePath)) {
        try {
          fs.unlinkSync(oldFilePath);
        } catch {
          // Bỏ qua lỗi xóa file cũ
        }
      }
    }
  }

  return await courseModel.update(courseId, payload);
};

/**
 * Xóa 1 khóa học (WBS 3.6)
 */
const deleteCourse = async (id, actor = null) => {
  const courseId = parseInt(id, 10);
  if (isNaN(courseId) || courseId <= 0) {
    const error = new Error('ID khóa học không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const existingCourse = await courseModel.findById(courseId);
  if (!existingCourse) {
    const error = new Error('Không tìm thấy khóa học để xóa');
    error.statusCode = 404;
    throw error;
  }
  await access.assertCanManageCourse(actor, courseId);

  // Xóa ảnh đại diện vật lý nếu có
  if (existingCourse.thumbnail_url && existingCourse.thumbnail_url.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, '../../', existingCourse.thumbnail_url);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Bỏ qua
      }
    }
  }

  return await courseModel.deleteById(courseId);
};

/**
 * Xóa nhiều khóa học (WBS 3.7)
 */
const bulkDeleteCourses = async (ids, actor = null) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    const error = new Error('Danh sách ID cần xóa không hợp lệ hoặc đang rỗng');
    error.statusCode = 400;
    throw error;
  }

  const validIds = ids.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id) && id > 0);
  if (validIds.length === 0) {
    const error = new Error('Không tìm thấy ID hợp lệ nào để xóa');
    error.statusCode = 400;
    throw error;
  }

  await access.assertCanManageCourses(actor, validIds);
  const affectedRows = await courseModel.bulkDelete(validIds);
  return { deletedCount: affectedRows };
};

/**
 * Đăng ký ghi danh khóa học (WBS 3.11)
 */
const enroll = async (userId, courseIdRaw) => {
  const courseId = parseInt(courseIdRaw, 10);
  if (isNaN(courseId) || courseId <= 0) {
    const error = new Error('ID khóa học không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const course = await courseModel.findById(courseId);
  if (!course) {
    const error = new Error('Khóa học không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  // Kiểm tra đã đăng ký chưa
  const existingEnrollment = await courseModel.findEnrollment(userId, courseId);
  if (existingEnrollment) {
    const error = new Error('Bạn đã đăng ký tham gia khóa học này từ trước');
    error.statusCode = 409;
    throw error;
  }

  return await courseModel.enrollCourse(userId, courseId);
};

/**
 * Lấy danh sách khóa học đã ghi danh của học viên (WBS 3.11)
 */
const getMyCourses = async (userId) => {
  return await courseModel.findUserEnrollments(userId);
};

const badRequest = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const parseId = (raw, label) => {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) throw badRequest(`${label} không hợp lệ`);
  return id;
};

/**
 * Admin phân công giáo viên phụ trách khóa học
 */
const assignTeacher = async (courseIdRaw, teacherIdRaw, actor) => {
  const courseId = parseId(courseIdRaw, 'ID khóa học');
  const teacherId = parseId(teacherIdRaw, 'ID giáo viên');

  const course = await courseModel.findById(courseId);
  if (!course) throw badRequest('Không tìm thấy khóa học', 404);

  const teacher = await userModel.findById(teacherId);
  if (!teacher) throw badRequest('Không tìm thấy tài khoản giáo viên', 404);
  if (teacher.role !== 'Teacher') throw badRequest('Chỉ có thể phân công tài khoản có vai trò Giáo viên');
  if (teacher.is_active === 0 || teacher.is_active === false) {
    throw badRequest('Tài khoản giáo viên này đang bị khóa');
  }

  const added = await courseTeacherModel.addTeacher(courseId, teacherId, 'assigned', actor?.id || null);
  if (!added) throw badRequest('Giáo viên này đã phụ trách khóa học từ trước', 409);

  const map = await courseTeacherModel.listTeachersByCourseIds([courseId]);
  return { course: { id: course.id, title: course.title }, teachers: map[courseId] || [] };
};

/**
 * Admin bỏ phân công giáo viên khỏi khóa học
 */
const unassignTeacher = async (courseIdRaw, teacherIdRaw) => {
  const courseId = parseId(courseIdRaw, 'ID khóa học');
  const teacherId = parseId(teacherIdRaw, 'ID giáo viên');

  const removed = await courseTeacherModel.removeTeacher(courseId, teacherId);
  if (!removed) throw badRequest('Giáo viên này không phụ trách khóa học', 404);

  const map = await courseTeacherModel.listTeachersByCourseIds([courseId]);
  return { teachers: map[courseId] || [] };
};

module.exports = {
  assignTeacher,
  unassignTeacher,
  getCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
  bulkDeleteCourses,
  enroll,
  getMyCourses
};
