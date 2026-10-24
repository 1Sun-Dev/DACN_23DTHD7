import api from './api';

/**
 * Service gọi API cho Phân hệ 7.0: Quản lý đề thi thử & Kiểm tra trình độ đầu vào
 */
export const examService = {
  /**
   * Lấy danh sách đề thi kèm bộ lọc theo loại đề thi, từ khóa và phân trang
   * @param {Object} params - { exam_type, keyword, page, limit }
   */
  async getExams(params = {}) {
    const response = await api.get('/exams', { params });
    return response;
  },

  /**
   * Lấy chi tiết một đề thi và danh sách câu hỏi
   * @param {number|string} id
   */
  async getExamById(id) {
    const response = await api.get(`/exams/${id}`);
    return response.data || response;
  },

  /**
   * Tạo đề thi thử mới (Role: Admin / Teacher)
   * @param {Object} data - { title, description, exam_type, duration_minutes, total_questions, pass_score, is_published, questionIds, randomConfig }
   */
  async createExam(data) {
    const response = await api.post('/exams', data);
    return response.data || response;
  },

  /**
   * Chỉnh sửa thông tin đề thi (Role: Admin / Teacher)
   * @param {number|string} id
   * @param {Object} data
   */
  async updateExam(id, data) {
    const response = await api.put(`/exams/${id}`, data);
    return response.data || response;
  },

  /**
   * Xóa đề thi (Role: Admin / Teacher)
   * @param {number|string} id
   */
  async deleteExam(id) {
    const response = await api.delete(`/exams/${id}`);
    return response;
  },

  /**
   * Bắt đầu lượt làm bài thi mới (Learner)
   * @param {number|string} id
   */
  async startExam(id) {
    const response = await api.post(`/exams/${id}/start`);
    return response.data || response;
  },

  /**
   * Nộp bài thi và nhận kết quả chấm tự động
   * @param {number|string} attemptId
   * @param {Array<{question_id: number, selected_option: string}>} answers
   */
  async submitExam(attemptId, answers) {
    const response = await api.post(`/exams/attempts/${attemptId}/submit`, { answers });
    return response.data || response;
  },

  /**
   * Lấy lịch sử làm bài thi của học viên hiện tại
   * @param {Object} params - { page, limit }
   */
  async getMyHistory(params = {}) {
    const response = await api.get('/exams/my-history', { params });
    return response;
  },

  /**
   * Xem lại chi tiết kết quả, đáp án đúng và lời giải thích bài thi
   * @param {number|string} attemptId
   */
  async getAttemptReview(attemptId) {
    const response = await api.get(`/exams/attempts/${attemptId}/review`);
    return response.data || response;
  },

  /**
   * Lấy danh sách câu hỏi trong ngân hàng đề thi
   * @param {Object} params - { toeic_part, difficulty_level, keyword, page, limit }
   */
  async getQuestions(params = {}) {
    const response = await api.get('/exams/questions', { params });
    return response;
  },

  /**
   * Thêm câu hỏi mới vào ngân hàng câu hỏi
   * @param {Object} data
   */
  async createQuestion(data) {
    const response = await api.post('/exams/questions', data);
    return response.data || response;
  }
};

export default examService;
