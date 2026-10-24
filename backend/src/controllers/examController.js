const examService = require('../services/examService');

const examController = {
  /**
   * GET /api/exams - Danh sách đề thi thử (WBS 7.2)
   */
  async getExams(req, res, next) {
    try {
      const result = await examService.getExams(req.query, req.user);
      res.status(200).json({
        success: true,
        message: 'Lấy danh sách đề thi thành công',
        data: result.items,
        pagination: {
          totalCount: result.totalCount,
          currentPage: result.currentPage,
          totalPages: result.totalPages
        }
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/exams/:id - Chi tiết 1 đề thi
   */
  async getExamDetails(req, res, next) {
    try {
      const { id } = req.params;
      const exam = await examService.getExamById(id, req.user);
      res.status(200).json({
        success: true,
        message: 'Lấy thông tin đề thi thành công',
        data: exam
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/exams - Tạo đề thi mới (WBS 7.3)
   */
  async createExam(req, res, next) {
    try {
      const exam = await examService.createExam(req.body);
      res.status(201).json({
        success: true,
        message: 'Tạo đề thi mới thành công',
        data: exam
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * PUT /api/exams/:id - Cập nhật đề thi (WBS 7.4)
   */
  async updateExam(req, res, next) {
    try {
      const { id } = req.params;
      const exam = await examService.updateExam(id, req.body);
      res.status(200).json({
        success: true,
        message: 'Cập nhật đề thi thành công',
        data: exam
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * DELETE /api/exams/:id - Xóa đề thi (WBS 7.5)
   */
  async deleteExam(req, res, next) {
    try {
      const { id } = req.params;
      await examService.deleteExam(id);
      res.status(200).json({
        success: true,
        message: 'Xóa đề thi thành công'
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/exams/:id/start - Bắt đầu làm bài thi mới (WBS 7.6)
   */
  async startExamAttempt(req, res, next) {
    try {
      const { id } = req.params;
      const userId = req.user.userId;
      const result = await examService.startExamAttempt(id, userId);

      res.status(201).json({
        success: true,
        message: 'Bắt đầu lượt làm bài thi thành công',
        data: result
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/exams/attempts/:attemptId/submit - Nộp bài và Tự động chấm điểm (WBS 7.6.4 & 7.7)
   */
  async submitExamAttempt(req, res, next) {
    try {
      const { attemptId } = req.params;
      const userId = req.user.userId;
      const { answers } = req.body;

      const result = await examService.submitExamAttempt(attemptId, userId, answers || []);

      res.status(200).json({
        success: true,
        message: 'Nộp bài và chấm điểm thành công',
        data: result
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/exams/my-history - Lịch sử làm bài thi của học viên (WBS 7.8)
   */
  async getMyHistory(req, res, next) {
    try {
      const userId = req.user.userId;
      const attempts = await examService.getUserHistory(userId);

      res.status(200).json({
        success: true,
        message: 'Lấy lịch sử làm bài thi thành công',
        data: attempts
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/exams/attempts/:attemptId/review - Xem lại chi tiết đáp án và giải thích ngữ pháp (WBS 7.8)
   */
  async getAttemptReview(req, res, next) {
    try {
      const { attemptId } = req.params;
      const userId = req.user.userId;
      const userRole = req.user.role;

      const review = await examService.getAttemptReview(attemptId, userId, userRole);

      res.status(200).json({
        success: true,
        message: 'Lấy chi tiết kết quả bài thi thành công',
        data: review
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/exams/questions - Danh sách câu hỏi trong ngân hàng câu hỏi
   */
  async getQuestions(req, res, next) {
    try {
      const result = await examService.getQuestions(req.query);
      res.status(200).json({
        success: true,
        message: 'Lấy danh sách câu hỏi thành công',
        data: result.items,
        totalCount: result.totalCount
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/exams/questions - Thêm câu hỏi mới vào ngân hàng câu hỏi
   */
  async createQuestion(req, res, next) {
    try {
      const questionId = await examService.createQuestion(req.body);
      res.status(201).json({
        success: true,
        message: 'Thêm câu hỏi mới vào ngân hàng thành công',
        data: { id: questionId }
      });
    } catch (err) {
      next(err);
    }
  }
};

module.exports = examController;
