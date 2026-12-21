const fs = require('fs');
const path = require('path');
const lessonModel = require('../models/lessonModel');
const courseModel = require('../models/courseModel');
const access = require('./courseAccessService');

/**
 * Lấy danh sách bài giảng của khóa học (WBS 4.2)
 */
const getLessonsByCourse = async (courseIdRaw) => {
  const courseId = parseInt(courseIdRaw, 10);
  if (isNaN(courseId) || courseId <= 0) {
    const error = new Error('ID khóa học không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const course = await courseModel.findById(courseId);
  if (!course) {
    const error = new Error('Không tìm thấy khóa học');
    error.statusCode = 404;
    throw error;
  }

  return await lessonModel.findByCourseId(courseId);
};

/**
 * Xem nội dung chi tiết một bài giảng (WBS 4.3)
 */
const getLessonById = async (idRaw) => {
  const id = parseInt(idRaw, 10);
  if (isNaN(id) || id <= 0) {
    const error = new Error('ID bài giảng không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const lesson = await lessonModel.findById(id);
  if (!lesson) {
    const error = new Error('Không tìm thấy bài giảng');
    error.statusCode = 404;
    throw error;
  }

  return lesson;
};

/** Chủ đề (topic) của bài giảng phải nằm trong cùng khóa học */
const assertTopicInCourse = async (topicId, courseId) => {
  if (!topicId) return;
  const topicCourseId = await lessonModel.findTopicCourseId(topicId);
  if (topicCourseId !== Number(courseId)) {
    const error = new Error('Chủ đề đã chọn không thuộc khóa học của bài giảng');
    error.statusCode = 400;
    throw error;
  }
};

/**
 * Thêm 1 bài giảng mới kèm upload video/audio/tài liệu (WBS 4.4)
 */
const createLesson = async (data, files, actor = null) => {
  const courseId = parseInt(data.courseId, 10);
  if (isNaN(courseId) || courseId <= 0) {
    const error = new Error('Vui lòng cung cấp courseId hợp lệ cho bài giảng');
    error.statusCode = 400;
    throw error;
  }

  const course = await courseModel.findById(courseId);
  if (!course) {
    const error = new Error('Khóa học được gán cho bài giảng không tồn tại');
    error.statusCode = 404;
    throw error;
  }
  await access.assertCanManageCourse(actor, courseId);

  if (!data.title || typeof data.title !== 'string' || data.title.trim().length === 0) {
    const error = new Error('Tiêu đề bài giảng không được để trống');
    error.statusCode = 400;
    throw error;
  }

  let videoUrl = data.videoUrl || null;
  let audioUrl = data.audioUrl || null;
  let attachmentUrl = data.attachmentUrl || null;

  if (files) {
    if (files.video && files.video.length > 0) {
      videoUrl = `/uploads/media/${files.video[0].filename}`;
    }
    if (files.audio && files.audio.length > 0) {
      audioUrl = `/uploads/media/${files.audio[0].filename}`;
    }
    if (files.attachment && files.attachment.length > 0) {
      attachmentUrl = `/uploads/documents/${files.attachment[0].filename}`;
    }
  }

  const topicId = data.topicId ? parseInt(data.topicId, 10) : null;
  await assertTopicInCourse(topicId, courseId);
  const durationSeconds = data.durationSeconds ? parseInt(data.durationSeconds, 10) : 0;
  const orderIndex = data.orderIndex ? parseInt(data.orderIndex, 10) : 1;

  return await lessonModel.create({
    courseId,
    topicId,
    title: data.title.trim(),
    contentHtml: data.contentHtml ? data.contentHtml.trim() : null,
    videoUrl,
    audioUrl,
    attachmentUrl,
    transcript: data.transcript ? data.transcript.trim() : null,
    durationSeconds: isNaN(durationSeconds) ? 0 : durationSeconds,
    orderIndex: isNaN(orderIndex) ? 1 : orderIndex
  });
};

/**
 * Sửa 1 bài giảng (WBS 4.5)
 */
const updateLesson = async (idRaw, data, files, actor = null) => {
  const id = parseInt(idRaw, 10);
  if (isNaN(id) || id <= 0) {
    const error = new Error('ID bài giảng không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const existing = await lessonModel.findById(id);
  if (!existing) {
    const error = new Error('Không tìm thấy bài giảng để cập nhật');
    error.statusCode = 404;
    throw error;
  }
  await access.assertCanManageCourse(actor, existing.course_id);

  const payload = {};

  if (data.title !== undefined) {
    if (!data.title || data.title.trim().length === 0) {
      const error = new Error('Tiêu đề bài giảng không được để trống');
      error.statusCode = 400;
      throw error;
    }
    payload.title = data.title.trim();
  }

  if (data.topicId !== undefined) {
    payload.topicId = data.topicId ? parseInt(data.topicId, 10) : null;
    await assertTopicInCourse(payload.topicId, existing.course_id);
  }

  if (data.contentHtml !== undefined) {
    payload.contentHtml = data.contentHtml ? data.contentHtml.trim() : null;
  }

  if (data.transcript !== undefined) {
    payload.transcript = data.transcript ? data.transcript.trim() : null;
  }

  if (data.durationSeconds !== undefined) {
    payload.durationSeconds = Math.max(0, parseInt(data.durationSeconds, 10) || 0);
  }

  if (data.orderIndex !== undefined) {
    payload.orderIndex = Math.max(1, parseInt(data.orderIndex, 10) || 1);
  }

  // Xử lý upload file mới & dọn dẹp file cũ
  if (files) {
    if (files.video && files.video.length > 0) {
      payload.videoUrl = `/uploads/media/${files.video[0].filename}`;
      removePhysicalFile(existing.video_url);
    }
    if (files.audio && files.audio.length > 0) {
      payload.audioUrl = `/uploads/media/${files.audio[0].filename}`;
      removePhysicalFile(existing.audio_url);
    }
    if (files.attachment && files.attachment.length > 0) {
      payload.attachmentUrl = `/uploads/documents/${files.attachment[0].filename}`;
      removePhysicalFile(existing.attachment_url);
    }
  }

  return await lessonModel.update(id, payload);
};

/**
 * Xóa 1 bài giảng (WBS 4.6)
 */
const deleteLesson = async (idRaw, actor = null) => {
  const id = parseInt(idRaw, 10);
  if (isNaN(id) || id <= 0) {
    const error = new Error('ID bài giảng không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const existing = await lessonModel.findById(id);
  if (!existing) {
    const error = new Error('Không tìm thấy bài giảng để xóa');
    error.statusCode = 404;
    throw error;
  }
  await access.assertCanManageCourse(actor, existing.course_id);

  // Dọn dẹp files
  removePhysicalFile(existing.video_url);
  removePhysicalFile(existing.audio_url);
  removePhysicalFile(existing.attachment_url);

  return await lessonModel.deleteById(id);
};

/**
 * Xóa nhiều bài giảng (WBS 4.7)
 */
const bulkDeleteLessons = async (ids, actor = null) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    const error = new Error('Danh sách ID bài giảng cần xóa không hợp lệ hoặc đang rỗng');
    error.statusCode = 400;
    throw error;
  }

  const validIds = ids.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id) && id > 0);
  if (validIds.length === 0) {
    const error = new Error('Không tìm thấy ID hợp lệ nào để xóa');
    error.statusCode = 400;
    throw error;
  }

  const courseIds = await lessonModel.findCourseIdsByLessonIds(validIds);
  await access.assertCanManageCourses(actor, courseIds);
  const deletedCount = await lessonModel.bulkDelete(validIds);
  return { deletedCount };
};

/**
 * Lấy đường dẫn file đính kèm để download (WBS 4.8)
 */
const getAttachmentFile = async (idRaw) => {
  const lesson = await getLessonById(idRaw);
  if (!lesson.attachment_url) {
    const error = new Error('Bài giảng này không có tài liệu đính kèm');
    error.statusCode = 404;
    throw error;
  }

  const filePath = path.join(__dirname, '../../', lesson.attachment_url);
  if (!fs.existsSync(filePath)) {
    const error = new Error('File tài liệu đính kèm không tồn tại trên hệ thống máy chủ');
    error.statusCode = 404;
    throw error;
  }

  return {
    filePath,
    filename: path.basename(filePath)
  };
};

/**
 * Xóa file vật lý trên disk
 */
const removePhysicalFile = (relativeUrl) => {
  if (relativeUrl && relativeUrl.startsWith('/uploads/')) {
    const fullPath = path.join(__dirname, '../../', relativeUrl);
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Bỏ qua lỗi xóa file
      }
    }
  }
};

// =========================================================================
// SERVICES CHO GHI CHÚ BÀI HỌC (LESSON NOTES - WBS 4.9 -> 4.11)
// =========================================================================

/**
 * Lấy ghi chú bài giảng của học viên (WBS 4.9)
 */
const getLessonNotes = async (lessonIdRaw, userId) => {
  const lessonId = parseInt(lessonIdRaw, 10);
  if (isNaN(lessonId) || lessonId <= 0) {
    const error = new Error('ID bài giảng không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  return await lessonModel.findNotesByLessonAndUser(lessonId, userId);
};

/**
 * Tạo mới ghi chú kèm timestamp (WBS 4.9)
 */
const createLessonNote = async (userId, lessonIdRaw, { videoTimestampSeconds, noteContent }) => {
  const lessonId = parseInt(lessonIdRaw, 10);
  if (isNaN(lessonId) || lessonId <= 0) {
    const error = new Error('ID bài giảng không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  if (!noteContent || typeof noteContent !== 'string' || noteContent.trim().length === 0) {
    const error = new Error('Nội dung ghi chú không được để trống');
    error.statusCode = 400;
    throw error;
  }

  const lesson = await lessonModel.findById(lessonId);
  if (!lesson) {
    const error = new Error('Bài giảng không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  return await lessonModel.createNote({
    userId,
    lessonId,
    videoTimestampSeconds: videoTimestampSeconds || 0,
    noteContent: noteContent.trim()
  });
};

/**
 * Sửa ghi chú bài học (WBS 4.10)
 */
const updateLessonNote = async (userId, noteIdRaw, noteContent) => {
  const noteId = parseInt(noteIdRaw, 10);
  if (isNaN(noteId) || noteId <= 0) {
    const error = new Error('ID ghi chú không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  if (!noteContent || typeof noteContent !== 'string' || noteContent.trim().length === 0) {
    const error = new Error('Nội dung ghi chú không được để trống');
    error.statusCode = 400;
    throw error;
  }

  const existingNote = await lessonModel.findNoteById(noteId);
  if (!existingNote) {
    const error = new Error('Không tìm thấy ghi chú');
    error.statusCode = 404;
    throw error;
  }

  if (existingNote.user_id !== userId) {
    const error = new Error('Bạn không có quyền chỉnh sửa ghi chú này');
    error.statusCode = 403;
    throw error;
  }

  return await lessonModel.updateNote(noteId, noteContent.trim());
};

/**
 * Xóa ghi chú bài học (WBS 4.11)
 */
const deleteLessonNote = async (userId, noteIdRaw) => {
  const noteId = parseInt(noteIdRaw, 10);
  if (isNaN(noteId) || noteId <= 0) {
    const error = new Error('ID ghi chú không hợp lệ');
    error.statusCode = 400;
    throw error;
  }

  const existingNote = await lessonModel.findNoteById(noteId);
  if (!existingNote) {
    const error = new Error('Không tìm thấy ghi chú');
    error.statusCode = 404;
    throw error;
  }

  if (existingNote.user_id !== userId) {
    const error = new Error('Bạn không có quyền xóa ghi chú này');
    error.statusCode = 403;
    throw error;
  }

  return await lessonModel.deleteNote(noteId);
};

module.exports = {
  getLessonsByCourse,
  getLessonById,
  createLesson,
  updateLesson,
  deleteLesson,
  bulkDeleteLessons,
  getAttachmentFile,
  getLessonNotes,
  createLessonNote,
  updateLessonNote,
  deleteLessonNote
};
