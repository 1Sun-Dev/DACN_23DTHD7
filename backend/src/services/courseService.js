const fs = require('fs');
const path = require('path');
const courseModel = require('../models/courseModel');

const VALID_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'TOEIC', 'IELTS'];

/**
 * Lấy danh sách khóa học có tìm kiếm, lọc và phân trang (WBS 3.2, 3.8, 3.9, 3.10)
 */
const getCourses = async ({
  keyword = '',
  level = '',
  page = 1,
  limit = 10,
  includeUnpublished = false
} = {}) => {
  return await courseModel.findAll({
    keyword,
    level,
    page,
    limit,
    isPublishedOnly: !includeUnpublished
  });
};

/**
 * Lấy chi tiết 1 khóa học kèm danh sách chủ đề & bài giảng (WBS 3.3)
 */
const getCourseById = async (id, userId = null) => {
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

  return {
    ...course,
    is_enrolled: isEnrolled,
    enrollment
  };
};

/**
 * Thêm một khóa học mới (WBS 3.4)
 */
const createCourse = async ({ title, description, level, isPublished }, file) => {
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

  return await courseModel.create({
    title: title.trim(),
    description: description ? description.trim() : null,
    level: courseLevel,
    thumbnailUrl,
    isPublished: isPub
  });
};

/**
 * Cập nhật thông tin khóa học (WBS 3.5)
 */
const updateCourse = async (id, updateData, file) => {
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
const deleteCourse = async (id) => {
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
const bulkDeleteCourses = async (ids) => {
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

module.exports = {
  getCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
  bulkDeleteCourses,
  enroll,
  getMyCourses
};
