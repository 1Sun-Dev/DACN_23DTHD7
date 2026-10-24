import api from './api';

/**
 * Service gọi API cho Phân hệ 9.0: Quản lý điểm học tập & Xuất chứng nhận
 */
export const gradeService = {
  /**
   * Xem điểm và nhận xét của 1 bài nộp
   * @param {number|string} submissionId
   */
  async getGradeBySubmissionId(submissionId) {
    const response = await api.get(`/grades/submission/${submissionId}`);
    return response.data || response;
  },

  /**
   * Lấy danh sách điểm có bộ lọc và phân trang
   * @param {Object} params - { courseId, exerciseId, userId, submissionType, keyword, page, limit }
   */
  async getGrades(params = {}) {
    const response = await api.get('/grades', { params });
    return response;
  },

  /**
   * Giảng viên chấm điểm cho 1 bài nộp
   * @param {Object} data - { submission_id, grammar_score, vocabulary_score, fluency_coherence_score, teacher_feedback }
   */
  async gradeSubmission(data) {
    const response = await api.post('/grades', data);
    return response.data || response;
  },

  /**
   * Sửa điểm cho 1 bài nộp
   * @param {number|string} id
   * @param {Object} data
   */
  async updateGrade(id, data) {
    const response = await api.put(`/grades/${id}`, data);
    return response.data || response;
  },

  /**
   * Sửa điểm hàng loạt cho nhiều bài nộp trong Transaction
   * @param {Array} grades - Mảng [{ id, grammar_score, vocabulary_score, fluency_coherence_score, teacher_feedback }]
   */
  async bulkUpdateGrades(grades) {
    const response = await api.put('/grades/bulk-update', { grades });
    return response.data || response;
  },

  /**
   * Xóa điểm của 1 bài nộp và khôi phục trạng thái về 'submitted'
   * @param {number|string} id
   */
  async deleteGrade(id) {
    const response = await api.delete(`/grades/${id}`);
    return response;
  },

  /**
   * Lấy điểm trung bình của 1 học viên cụ thể
   * @param {number|string} userId
   */
  async getLearnerAverages(userId) {
    const response = await api.get(`/grades/averages/${userId}`);
    return response.data || response;
  },

  /**
   * Lấy danh sách điểm trung bình của tất cả học viên (dành cho Teacher/Admin)
   * @param {Object} params - { page, limit, keyword }
   */
  async getAllLearnersAverages(params = {}) {
    const response = await api.get('/grades/averages', { params });
    return response;
  },

  /**
   * Lấy dữ liệu thống kê tiến độ học tập 4 kỹ năng & Streak
   * @param {number|string} userId
   */
  async getProgressStats(userId) {
    const response = await api.get(`/grades/progress-stats/${userId}`);
    return response.data || response;
  },

  /**
   * Kiểm tra điều kiện và cấp chứng chỉ hoàn thành khóa học
   * @param {Object} data - { courseId, userId }
   */
  async issueCertificate(data) {
    const response = await api.post('/grades/certificates/issue', data);
    return response.data || response;
  }
};

export default gradeService;
