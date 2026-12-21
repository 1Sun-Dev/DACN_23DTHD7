const fs = require('fs');
const lessonService = require('../services/lessonService');
const { actorOf } = require('../services/courseAccessService');

/** Bị từ chối / lỗi thì xóa các file multer vừa lưu */
const discardUploads = (req) => {
  Object.values(req.files || {})
    .flat()
    .forEach((f) => f?.path && fs.promises.unlink(f.path).catch(() => {}));
};

/**
 * Lấy danh sách bài giảng của khóa học (WBS 4.2)
 * Method: GET /api/courses/:courseId/lessons
 */
const getLessonsByCourse = async (req, res, next) => {
  try {
    const { courseId } = req.params;
    const lessons = await lessonService.getLessonsByCourse(courseId);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách bài giảng thành công',
      data: lessons
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Xem nội dung chi tiết 1 bài giảng (WBS 4.3)
 * Method: GET /api/lessons/:id
 */
const getLessonDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const lesson = await lessonService.getLessonById(id);

    return res.status(200).json({
      success: true,
      message: 'Lấy chi tiết bài giảng thành công',
      data: lesson
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Thêm 1 bài giảng mới (WBS 4.4)
 * Method: POST /api/lessons
 */
const createLesson = async (req, res, next) => {
  try {
    const lessonData = req.body;
    const files = req.files;

    const newLesson = await lessonService.createLesson(lessonData, files, actorOf(req.user));

    return res.status(201).json({
      success: true,
      message: 'Thêm bài giảng mới thành công!',
      data: newLesson
    });
  } catch (error) {
    discardUploads(req);
    next(error);
  }
};

/**
 * Chỉnh sửa 1 bài giảng (WBS 4.5)
 * Method: PUT /api/lessons/:id
 */
const updateLesson = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    const files = req.files;

    const updated = await lessonService.updateLesson(id, updateData, files, actorOf(req.user));

    return res.status(200).json({
      success: true,
      message: 'Cập nhật bài giảng thành công!',
      data: updated
    });
  } catch (error) {
    discardUploads(req);
    next(error);
  }
};

/**
 * Xóa 1 bài giảng (WBS 4.6)
 * Method: DELETE /api/lessons/:id
 */
const deleteLesson = async (req, res, next) => {
  try {
    const { id } = req.params;
    await lessonService.deleteLesson(id, actorOf(req.user));

    return res.status(200).json({
      success: true,
      message: 'Xóa bài giảng thành công!'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Xóa nhiều bài giảng (WBS 4.7)
 * Method: POST /api/lessons/bulk-delete
 */
const bulkDeleteLessons = async (req, res, next) => {
  try {
    const { ids } = req.body;
    const result = await lessonService.bulkDeleteLessons(ids, actorOf(req.user));

    return res.status(200).json({
      success: true,
      message: `Đã xóa thành công ${result.deletedCount} bài giảng!`,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Download tài liệu bài giảng đính kèm (WBS 4.8)
 * Method: GET /api/lessons/:id/download
 */
const downloadAttachment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { filePath, filename } = await lessonService.getAttachmentFile(id);

    return res.download(filePath, filename);
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// CONTROLLERS GHI CHÚ BÀI HỌC (WBS 4.9 -> 4.11)
// =========================================================================

/**
 * Lấy ghi chú bài giảng của học viên (WBS 4.9)
 * Method: GET /api/lessons/:lessonId/notes
 */
const getLessonNotes = async (req, res, next) => {
  try {
    const { lessonId } = req.params;
    const userId = req.user.userId || req.user.id;

    const notes = await lessonService.getLessonNotes(lessonId, userId);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách ghi chú thành công',
      data: notes
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Tạo mới ghi chú kèm timestamp video (WBS 4.9)
 * Method: POST /api/lessons/:lessonId/notes
 */
const createLessonNote = async (req, res, next) => {
  try {
    const { lessonId } = req.params;
    const userId = req.user.userId || req.user.id;
    const { videoTimestampSeconds, noteContent } = req.body;

    const newNote = await lessonService.createLessonNote(userId, lessonId, {
      videoTimestampSeconds,
      noteContent
    });

    return res.status(201).json({
      success: true,
      message: 'Tạo ghi chú thành công!',
      data: newNote
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Chỉnh sửa 1 ghi chú (WBS 4.10)
 * Method: PUT /api/notes/:id
 */
const updateLessonNote = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId || req.user.id;
    const { noteContent } = req.body;

    const updatedNote = await lessonService.updateLessonNote(userId, id, noteContent);

    return res.status(200).json({
      success: true,
      message: 'Cập nhật ghi chú thành công!',
      data: updatedNote
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Xóa 1 ghi chú (WBS 4.11)
 * Method: DELETE /api/notes/:id
 */
const deleteLessonNote = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId || req.user.id;

    await lessonService.deleteLessonNote(userId, id);

    return res.status(200).json({
      success: true,
      message: 'Đã xóa ghi chú thành công!'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getLessonsByCourse,
  getLessonDetails,
  createLesson,
  updateLesson,
  deleteLesson,
  bulkDeleteLessons,
  downloadAttachment,
  getLessonNotes,
  createLessonNote,
  updateLessonNote,
  deleteLessonNote
};
