import api from './api';

/**
 * Service gọi API cho Phân hệ 8.0: Quản lý bài nộp Writing & Speaking
 */
export const submissionService = {
  /**
   * Lấy danh sách bài nộp có bộ lọc, tìm kiếm và phân trang
   * @param {Object} params - { page, limit, exerciseId, submissionType, status, keyword, userId }
   */
  async getSubmissions(params = {}) {
    const response = await api.get('/submissions', { params });
    return response;
  },

  /**
   * Xem chi tiết 1 bài nộp
   * @param {number|string} id
   */
  async getSubmissionById(id) {
    const response = await api.get(`/submissions/${id}`);
    return response.data || response;
  },

  /**
   * Nộp bài viết Writing
   * @param {Object} data - { exerciseId, writingContent }
   */
  async submitWriting(data) {
    const response = await api.post('/submissions/writing', data);
    return response.data || response;
  },

  /**
   * Nộp bài thu âm Speaking (FormData kèm file audio)
   * @param {FormData} formData
   */
  async submitSpeaking(formData) {
    const response = await api.post('/submissions/speaking', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return response.data || response;
  },

  /**
   * Chỉnh sửa bài nộp (chỉ khi chưa chấm)
   * @param {number|string} id
   * @param {FormData|Object} data
   */
  async updateSubmission(id, data) {
    const isFormData = data instanceof FormData;
    const response = await api.put(`/submissions/${id}`, data, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {}
    });
    return response.data || response;
  },

  /**
   * Xóa 1 bài nộp
   * @param {number|string} id
   */
  async deleteSubmission(id) {
    const response = await api.delete(`/submissions/${id}`);
    return response.data || response;
  },

  /**
   * Giảng viên chấm điểm bài nộp (Role: Admin / Teacher)
   * @param {number|string} id
   * @param {Object} data - { score, feedback }
   */
  async gradeSubmission(id, data) {
    const response = await api.post(`/submissions/${id}/grade`, data);
    return response.data || response;
  },

  /**
   * Lấy danh sách bài tập thực hành (Writing / Speaking)
   * @param {Object} params - { skillType, limit }
   */
  async getExercises(params = {}) {
    const response = await api.get('/submissions/exercises', { params });
    return response.data || response;
  }
};

export default submissionService;
