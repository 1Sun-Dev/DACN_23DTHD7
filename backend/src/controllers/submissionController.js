const submissionService = require('../services/submissionService');

/**
 * Controller xử lý các yêu cầu cho Phân hệ 8.0: Quản lý bài nộp học viên
 */
const submissionController = {
  /**
   * Lấy danh sách bài nộp có bộ lọc (WBS 8.2, 8.7)
   * GET /api/submissions
   */
  async getSubmissions(req, res, next) {
    try {
      const result = await submissionService.getSubmissions(req.query, req.user);
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách bài nộp thành công',
        data: result.items,
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.total,
          totalPages: result.totalPages
        }
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Xem chi tiết 1 bài nộp (WBS 8.2)
   * GET /api/submissions/:id
   */
  async getSubmissionDetails(req, res, next) {
    try {
      const submission = await submissionService.getSubmissionDetails(req.params.id, req.user);
      return res.status(200).json({
        success: true,
        message: 'Lấy chi tiết bài nộp thành công',
        data: submission
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Nộp bài viết Writing (WBS 8.3.3, 8.3.4)
   * POST /api/submissions/writing
   */
  async submitWriting(req, res, next) {
    try {
      const { exerciseId, writingContent } = req.body;
      const submission = await submissionService.submitWriting({
        userId: req.user.userId,
        exerciseId,
        writingContent
      });
      return res.status(201).json({
        success: true,
        message: 'Nộp bài viết Writing thành công!',
        data: submission
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Nộp bài thu âm Speaking (WBS 8.4.3, 8.4.4)
   * POST /api/submissions/speaking
   */
  async submitSpeaking(req, res, next) {
    try {
      const { exerciseId, audioDurationSeconds } = req.body;
      const file = req.file;

      const submission = await submissionService.submitSpeaking({
        userId: req.user.userId,
        exerciseId,
        file,
        audioDurationSeconds
      });

      return res.status(201).json({
        success: true,
        message: 'Nộp bài thu âm Speaking thành công!',
        data: submission
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Chỉnh sửa bài nộp (WBS 8.5)
   * PUT /api/submissions/:id
   */
  async updateSubmission(req, res, next) {
    try {
      const { writingContent, audioDurationSeconds } = req.body;
      const file = req.file;

      const updated = await submissionService.updateSubmission(
        req.params.id,
        req.user,
        { writingContent, audioDurationSeconds },
        file
      );

      return res.status(200).json({
        success: true,
        message: 'Cập nhật bài nộp thành công!',
        data: updated
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Xóa bài nộp (WBS 8.6)
   * DELETE /api/submissions/:id
   */
  async deleteSubmission(req, res, next) {
    try {
      const result = await submissionService.deleteSubmission(req.params.id, req.user);
      return res.status(200).json({
        success: true,
        message: 'Xóa bài nộp thành công',
        data: result
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Chấm điểm bài nộp (WBS 8.7)
   * POST /api/submissions/:id/grade
   */
  async gradeSubmission(req, res, next) {
    try {
      const { score, feedback } = req.body;
      const graded = await submissionService.gradeSubmission(req.params.id, req.user, {
        score,
        feedback
      });

      return res.status(200).json({
        success: true,
        message: 'Chấm điểm bài nộp thành công!',
        data: graded
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Lấy danh sách bài tập thực hành
   * GET /api/submissions/exercises
   */
  async getExercises(req, res, next) {
    try {
      const exercises = await submissionService.getExercises(req.query);
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách bài tập thành công',
        data: exercises
      });
    } catch (err) {
      next(err);
    }
  }
};

module.exports = submissionController;
