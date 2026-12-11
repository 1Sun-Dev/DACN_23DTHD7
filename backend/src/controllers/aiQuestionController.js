const aiQuestionService = require('../services/aiQuestionService');

const aiQuestionController = {
  /**
   * GET /api/ai-questions/health - Kiểm tra kết nối Ollama & model english-qg
   */
  async checkHealth(req, res, next) {
    try {
      const health = await aiQuestionService.checkOllamaHealth();
      const statusCode = health.online ? 200 : 503;

      return res.status(statusCode).json({
        success: health.online,
        message: health.online
          ? health.modelLoaded
            ? `Ollama đang hoạt động và đã nạp model '${health.targetModel}'`
            : `Ollama đang hoạt động nhưng chưa tìm thấy model '${health.targetModel}'`
          : `Không thể kết nối tới Ollama tại ${health.baseUrl}`,
        data: health
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * POST /api/ai-questions/generate - Sinh câu hỏi trắc nghiệm bằng AI & lưu ở trạng thái pending
   */
  async generateQuestions(req, res, next) {
    try {
      const {
        topic,
        cefr_level,
        cefrLevel,
        toeic_part,
        toeicPart,
        count = 1
      } = req.body || {};

      const result = await aiQuestionService.generateAndSaveQuestions({
        topic,
        cefrLevel: cefr_level || cefrLevel || 'B1',
        toeicPart: toeic_part || toeicPart || 'Part5',
        count
      });

      const statusCode = result.savedCount > 0 ? 200 : 502;
      return res.status(statusCode).json({
        success: result.savedCount > 0,
        message:
          result.savedCount > 0
            ? `Đã sinh và lưu ${result.savedCount}/${result.requestedCount} câu hỏi ở trạng thái chờ duyệt (pending)`
            : 'Không thể sinh được câu hỏi hợp lệ từ mô hình AI',
        data: result
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * GET /api/ai-questions - Lấy danh sách câu hỏi AI theo trạng thái duyệt
   */
  async getAiQuestions(req, res, next) {
    try {
      const { status = 'pending', page = 1, limit = 20 } = req.query;
      const result = await aiQuestionService.getAiQuestions({ status, page, limit });

      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách câu hỏi AI thành công',
        data: result.items,
        pagination: result.pagination
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * PATCH /api/ai-questions/:id/review - Duyệt (approved) hoặc từ chối (rejected) câu hỏi AI
   */
  async reviewAiQuestion(req, res, next) {
    try {
      const { id } = req.params;
      const updated = await aiQuestionService.reviewAiQuestion(id, req.body);

      const actionLabel = updated.ai_review_status === 'approved' ? 'duyệt' : 'từ chối';
      return res.status(200).json({
        success: true,
        message: `Đã ${actionLabel} câu hỏi AI #${id} thành công`,
        data: updated
      });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = aiQuestionController;
