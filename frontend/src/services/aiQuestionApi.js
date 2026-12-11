import api from './api';

const aiQuestionApi = {
  /**
   * Kiểm tra trạng thái kết nối Ollama và model english-qg
   */
  checkAiHealth() {
    return api.get('/ai-questions/health');
  },

  /**
   * Gọi AI sinh câu hỏi trắc nghiệm mới (timeout 3 phút cho Ollama cục bộ)
   */
  generateAiQuestions(payload) {
    return api.post('/ai-questions/generate', payload, {
      timeout: 180000,
    });
  },

  /**
   * Lấy danh sách câu hỏi AI theo trạng thái duyệt (pending | approved | rejected)
   */
  getAiQuestions({ status = 'pending', page = 1, limit = 20 } = {}) {
    return api.get('/ai-questions', {
      params: { status, page, limit },
    });
  },

  /**
   * Duyệt hoặc từ chối câu hỏi AI (hỗ trợ chỉnh sửa nội dung trước khi duyệt)
   */
  reviewAiQuestion(id, payload) {
    return api.patch(`/ai-questions/${id}/review`, payload);
  },
};

export default aiQuestionApi;
export { aiQuestionApi };
