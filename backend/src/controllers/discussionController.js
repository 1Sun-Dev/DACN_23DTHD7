const discussionService = require('../services/discussionService');

/**
 * Controller xử lý các yêu cầu Thảo luận bài học (WBS 10.0)
 */
const discussionController = {
  /**
   * GET /api/lessons/:lessonId/discussions
   * Hiển thị danh sách thảo luận của bài giảng theo cấu trúc phân cấp (WBS 10.2)
   */
  async getLessonDiscussions(req, res, next) {
    try {
      const { lessonId } = req.params;
      const result = await discussionService.getDiscussionsByLesson(lessonId);

      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách thảo luận bài giảng thành công',
        data: result.discussions,
        total: result.totalDiscussions,
        lesson: result.lesson
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/lessons/:lessonId/discussions
   * Gửi bình luận thảo luận mới từ bàn phím hoặc kèm ảnh (WBS 10.3, 10.4)
   */
  async createDiscussion(req, res, next) {
    try {
      const { lessonId } = req.params;
      const { content } = req.body;
      const userId = req.user.userId;
      const file = req.file;

      const newDiscussion = await discussionService.createDiscussion({
        lessonId,
        userId,
        content,
        file
      });

      return res.status(201).json({
        success: true,
        message: 'Gửi bình luận thảo luận thành công',
        data: newDiscussion
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/discussions/:commentId/reply
   * Trả lời 1 bình luận thảo luận (WBS 10.5)
   */
  async replyDiscussion(req, res, next) {
    try {
      const { commentId } = req.params;
      const { content } = req.body;
      const userId = req.user.userId;
      const file = req.file;

      const reply = await discussionService.replyDiscussion({
        commentId,
        userId,
        content,
        file
      });

      return res.status(201).json({
        success: true,
        message: 'Gửi câu trả lời thảo luận thành công',
        data: reply
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * PUT /api/discussions/:id
   * Sửa 1 bình luận thảo luận (WBS 10.6)
   */
  async updateDiscussion(req, res, next) {
    try {
      const { id } = req.params;
      const { content } = req.body;
      const userId = req.user.userId;
      const file = req.file;

      const updated = await discussionService.updateDiscussion({
        id,
        userId,
        content,
        file
      });

      return res.status(200).json({
        success: true,
        message: 'Chỉnh sửa bình luận thành công',
        data: updated
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * DELETE /api/discussions/:id
   * Xóa 1 bình luận thảo luận (WBS 10.7)
   */
  async deleteDiscussion(req, res, next) {
    try {
      const { id } = req.params;
      const userId = req.user.userId;
      const userRole = req.user.role;

      const result = await discussionService.deleteDiscussion({
        id,
        userId,
        userRole
      });

      return res.status(200).json({
        success: true,
        message: 'Xóa bình luận thảo luận thành công',
        data: result
      });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = discussionController;
