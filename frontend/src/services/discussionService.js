import api from './api';

/**
 * Service gọi API cho Phân hệ 10.0: Quản lý thảo luận bài học
 */
export const discussionService = {
  /**
   * Lấy danh sách thảo luận của bài giảng theo cấu trúc phân cấp (WBS 10.2)
   * @param {number|string} lessonId
   */
  async getDiscussionsByLesson(lessonId) {
    const response = await api.get(`/lessons/${lessonId}/discussions`);
    return response;
  },

  /**
   * Gửi 1 bình luận thảo luận mới (WBS 10.3, 10.4)
   * @param {number|string} lessonId
   * @param {FormData|Object} data
   */
  async createDiscussion(lessonId, data) {
    const isFormData = data instanceof FormData;
    const config = isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : {};
    const response = await api.post(`/lessons/${lessonId}/discussions`, data, config);
    return response;
  },

  /**
   * Trả lời 1 bình luận thảo luận (WBS 10.5)
   * @param {number|string} commentId
   * @param {FormData|Object} data
   */
  async replyDiscussion(commentId, data) {
    const isFormData = data instanceof FormData;
    const config = isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : {};
    const response = await api.post(`/discussions/${commentId}/reply`, data, config);
    return response;
  },

  /**
   * Chỉnh sửa 1 bình luận thảo luận (WBS 10.6)
   * @param {number|string} id
   * @param {FormData|Object} data
   */
  async updateDiscussion(id, data) {
    const isFormData = data instanceof FormData;
    const config = isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : {};
    const response = await api.put(`/discussions/${id}`, data, config);
    return response;
  },

  /**
   * Xóa 1 bình luận thảo luận (WBS 10.7)
   * @param {number|string} id
   */
  async deleteDiscussion(id) {
    const response = await api.delete(`/discussions/${id}`);
    return response;
  }
};

export default discussionService;
