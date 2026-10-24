const gradeService = require('../services/gradeService');

/**
 * Controller xử lý các yêu cầu cho Phân hệ 9.0: Quản lý điểm học tập & Chứng chỉ
 */
const gradeController = {
  /**
   * Xem điểm và nhận xét của 1 bài nộp (WBS 9.2)
   * GET /api/grades/submission/:submissionId
   */
  async getGradeBySubmission(req, res, next) {
    try {
      const grade = await gradeService.getGradeBySubmissionId(req.params.submissionId, req.user);
      return res.status(200).json({
        success: true,
        message: 'Lấy thông tin điểm bài nộp thành công',
        data: grade
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Xem danh sách điểm của nhiều bài nộp (WBS 9.3)
   * GET /api/grades
   */
  async getGrades(req, res, next) {
    try {
      const result = await gradeService.getGrades(req.query, req.user);
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách điểm thành công',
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
   * Chấm điểm cho 1 bài nộp (WBS 9.4)
   * POST /api/grades
   */
  async gradeSubmission(req, res, next) {
    try {
      const {
        submission_id,
        submissionId,
        grammar_score,
        grammarScore,
        vocabulary_score,
        vocabularyScore,
        fluency_coherence_score,
        fluencyCoherenceScore,
        teacher_feedback,
        teacherFeedback
      } = req.body;

      const subId = submission_id || submissionId;
      const gScore = grammar_score !== undefined ? grammar_score : grammarScore;
      const vScore = vocabulary_score !== undefined ? vocabulary_score : vocabularyScore;
      const fScore = fluency_coherence_score !== undefined ? fluency_coherence_score : fluencyCoherenceScore;
      const feedback = teacher_feedback !== undefined ? teacher_feedback : teacherFeedback;

      const grade = await gradeService.gradeSubmission({
        submissionId: subId,
        graderId: req.user.userId,
        grammarScore: gScore,
        vocabularyScore: vScore,
        fluencyCoherenceScore: fScore,
        teacherFeedback: feedback
      });

      return res.status(201).json({
        success: true,
        message: 'Chấm điểm bài nộp thành công!',
        data: grade
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Sửa điểm cho 1 bài nộp (WBS 9.5)
   * PUT /api/grades/:id
   */
  async updateGrade(req, res, next) {
    try {
      const {
        grammar_score,
        grammarScore,
        vocabulary_score,
        vocabularyScore,
        fluency_coherence_score,
        fluencyCoherenceScore,
        teacher_feedback,
        teacherFeedback
      } = req.body;

      const gScore = grammar_score !== undefined ? grammar_score : grammarScore;
      const vScore = vocabulary_score !== undefined ? vocabulary_score : vocabularyScore;
      const fScore = fluency_coherence_score !== undefined ? fluency_coherence_score : fluencyCoherenceScore;
      const feedback = teacher_feedback !== undefined ? teacher_feedback : teacherFeedback;

      const grade = await gradeService.updateGrade(req.params.id, {
        grammarScore: gScore,
        vocabularyScore: vScore,
        fluencyCoherenceScore: fScore,
        teacherFeedback: feedback
      });

      return res.status(200).json({
        success: true,
        message: 'Cập nhật điểm bài nộp thành công!',
        data: grade
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Sửa điểm hàng loạt cho nhiều bài nộp (WBS 9.6)
   * PUT /api/grades/bulk-update
   */
  async bulkUpdateGrades(req, res, next) {
    try {
      const { grades } = req.body;
      const result = await gradeService.bulkUpdateGrades(grades);
      return res.status(200).json({
        success: true,
        message: `Đã cập nhật thành công ${result.updatedCount} bài nộp`,
        data: result
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Xóa điểm của 1 bài nộp (WBS 9.7)
   * DELETE /api/grades/:id
   */
  async deleteGrade(req, res, next) {
    try {
      const result = await gradeService.deleteGrade(req.params.id);
      return res.status(200).json({
        success: true,
        message: 'Xóa điểm bài nộp thành công',
        data: result
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Tính điểm trung bình của 1 học viên (WBS 9.8)
   * GET /api/grades/averages/:userId
   */
  async getLearnerAverages(req, res, next) {
    try {
      const averages = await gradeService.getLearnerAverages(req.params.userId, req.user);
      return res.status(200).json({
        success: true,
        message: 'Tính điểm trung bình học viên thành công',
        data: averages
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Hiển thị danh sách điểm trung bình của nhiều học viên (WBS 9.9)
   * GET /api/grades/averages
   */
  async getAllLearnersAverages(req, res, next) {
    try {
      const result = await gradeService.getAllLearnersAverages(req.query);
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách điểm trung bình thành công',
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
   * Tổng hợp dữ liệu thống kê tiến độ học tập (WBS 9.10)
   * GET /api/grades/progress-stats/:userId
   */
  async getProgressStats(req, res, next) {
    try {
      const stats = await gradeService.getLearnerProgressStats(req.params.userId, req.user);
      return res.status(200).json({
        success: true,
        message: 'Lấy dữ liệu thống kê tiến độ học tập thành công',
        data: stats
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Cấp chứng chỉ hoàn thành khóa học (WBS 9.11)
   * POST /api/grades/certificates/issue
   */
  async issueCertificate(req, res, next) {
    try {
      const { courseId, course_id, userId, user_id } = req.body;
      const targetUserId = userId || user_id || req.user.userId;
      const targetCourseId = courseId || course_id;

      const result = await gradeService.issueCertificate({
        userId: targetUserId,
        courseId: targetCourseId
      });

      const statusCode = result.isNew ? 201 : 200;
      return res.status(statusCode).json({
        success: true,
        message: result.message,
        data: result.certificate
      });
    } catch (err) {
      next(err);
    }
  }
};

module.exports = gradeController;
