const fs = require('fs');
const path = require('path');
const discussionModel = require('../models/discussionModel');
const { directories } = require('../middlewares/uploadMiddleware');

/**
 * Xóa file ảnh đính kèm thảo luận trên đĩa khi bình luận bị xóa hoặc cập nhật ảnh mới
 */
const removeAttachmentFile = (attachmentUrl) => {
  if (!attachmentUrl) return;
  try {
    const filename = path.basename(attachmentUrl);
    const filePath = path.join(directories.discussions, filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.warn('Không thể xóa file ảnh thảo luận cũ:', err.message);
  }
};

const discussionService = {
  /**
   * Lấy danh sách thảo luận của bài giảng theo cấu trúc phân cấp (WBS 10.2)
   */
  async getDiscussionsByLesson(lessonId) {
    const lesson = await discussionModel.findLessonById(lessonId);
    if (!lesson) {
      const err = new Error('Không tìm thấy bài giảng');
      err.statusCode = 404;
      throw err;
    }

    const rows = await discussionModel.getDiscussionsByLessonId(lessonId);

    // Xây dựng cây thảo luận phân cấp: Root comment (parent_id = null) kèm mảng replies
    const rootMap = new Map();
    const roots = [];

    // Bước 1: Khởi tạo tất cả root comments
    rows.forEach((row) => {
      if (!row.parent_id) {
        const item = { ...row, replies: [] };
        rootMap.set(item.id, item);
        roots.push(item);
      }
    });

    // Bước 2: Gắn các reply vào root comment tương ứng
    rows.forEach((row) => {
      if (row.parent_id) {
        if (rootMap.has(row.parent_id)) {
          rootMap.get(row.parent_id).replies.push(row);
        } else {
          // Trường hợp trả lời lồng nhau: Tìm kiếm trong danh sách roots và replies
          let attached = false;
          for (const root of roots) {
            if (root.id === row.parent_id) {
              root.replies.push(row);
              attached = true;
              break;
            }
            const foundInReplies = root.replies.find((r) => r.id === row.parent_id);
            if (foundInReplies) {
              root.replies.push(row);
              attached = true;
              break;
            }
          }
          if (!attached) {
            roots.push({ ...row, replies: [] });
          }
        }
      }
    });

    // Sắp xếp các bình luận gốc: Mới nhất lên đầu (DESC), trong khi replies theo thứ tự thời gian (ASC)
    roots.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    return {
      lesson: {
        id: lesson.id,
        title: lesson.title,
        course_id: lesson.course_id
      },
      totalDiscussions: rows.length,
      discussions: roots
    };
  },

  /**
   * Tạo 1 bình luận thảo luận mới cho bài giảng (WBS 10.3, 10.4)
   */
  async createDiscussion({ lessonId, userId, content, file }) {
    if (!content || !content.trim()) {
      const err = new Error('Nội dung bình luận không được để trống');
      err.statusCode = 400;
      throw err;
    }

    const lesson = await discussionModel.findLessonById(lessonId);
    if (!lesson) {
      // Dọn dẹp file vừa tải lên nếu bài giảng không tồn tại
      if (file) removeAttachmentFile(file.filename);
      const err = new Error('Không tìm thấy bài giảng');
      err.statusCode = 404;
      throw err;
    }

    const attachment_image_url = file ? `/uploads/discussions/${file.filename}` : null;

    const insertId = await discussionModel.create({
      lesson_id: lessonId,
      user_id: userId,
      parent_id: null,
      content: content.trim(),
      attachment_image_url
    });

    const created = await discussionModel.findById(insertId);
    return {
      ...created,
      replies: []
    };
  },

  /**
   * Trả lời 1 bình luận thảo luận (WBS 10.5)
   */
  async replyDiscussion({ commentId, userId, content, file }) {
    if (!content || !content.trim()) {
      const err = new Error('Nội dung câu trả lời không được để trống');
      err.statusCode = 400;
      throw err;
    }

    const parentComment = await discussionModel.findById(commentId);
    if (!parentComment) {
      if (file) removeAttachmentFile(file.filename);
      const err = new Error('Không tìm thấy bình luận gốc cần trả lời');
      err.statusCode = 404;
      throw err;
    }

    const attachment_image_url = file ? `/uploads/discussions/${file.filename}` : null;

    // Nếu bình luận cha là một reply, gắn trực tiếp vào root parent để giữ phân cấp 2 cấp chuẩn
    const effectiveParentId = parentComment.parent_id ? parentComment.parent_id : parentComment.id;

    const insertId = await discussionModel.create({
      lesson_id: parentComment.lesson_id,
      user_id: userId,
      parent_id: effectiveParentId,
      content: content.trim(),
      attachment_image_url
    });

    const reply = await discussionModel.findById(insertId);
    return reply;
  },

  /**
   * Chỉnh sửa 1 bình luận thảo luận (WBS 10.6)
   */
  async updateDiscussion({ id, userId, content, file }) {
    if (!content || !content.trim()) {
      const err = new Error('Nội dung bình luận không được để trống');
      err.statusCode = 400;
      throw err;
    }

    const discussion = await discussionModel.findById(id);
    if (!discussion) {
      if (file) removeAttachmentFile(file.filename);
      const err = new Error('Không tìm thấy bình luận');
      err.statusCode = 404;
      throw err;
    }

    // Chỉ chủ sở hữu mới có quyền chỉnh sửa bình luận
    if (discussion.user_id !== Number(userId)) {
      if (file) removeAttachmentFile(file.filename);
      const err = new Error('Bạn chỉ có quyền chỉnh sửa bình luận của chính mình');
      err.statusCode = 403;
      throw err;
    }

    let attachment_image_url = undefined;
    if (file) {
      // Xóa ảnh cũ nếu có
      if (discussion.attachment_image_url) {
        removeAttachmentFile(discussion.attachment_image_url);
      }
      attachment_image_url = `/uploads/discussions/${file.filename}`;
    }

    await discussionModel.update(id, {
      content: content.trim(),
      attachment_image_url
    });

    const updated = await discussionModel.findById(id);
    return updated;
  },

  /**
   * Xóa 1 bình luận thảo luận (WBS 10.7)
   * Cho phép: Chủ sở hữu bình luận, Giảng viên (Teacher) hoặc Quản trị viên (Admin)
   */
  async deleteDiscussion({ id, userId, userRole }) {
    const discussion = await discussionModel.findById(id);
    if (!discussion) {
      const err = new Error('Không tìm thấy bình luận');
      err.statusCode = 404;
      throw err;
    }

    const isOwner = discussion.user_id === Number(userId);
    const isTeacherOrAdmin = ['Admin', 'Teacher'].includes(userRole);

    if (!isOwner && !isTeacherOrAdmin) {
      const err = new Error('Bạn không có quyền xóa bình luận này');
      err.statusCode = 403;
      throw err;
    }

    // Xóa file ảnh đính kèm nếu có
    if (discussion.attachment_image_url) {
      removeAttachmentFile(discussion.attachment_image_url);
    }

    await discussionModel.delete(id);

    return {
      id: Number(id),
      message: 'Xóa bình luận thành công'
    };
  }
};

module.exports = discussionService;
