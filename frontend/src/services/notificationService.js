import api from './api';

/**
 * Service gọi API cho Phân hệ 11.0: Quản lý thông báo hệ thống & Đặt lịch nhắc học
 */
export const notificationService = {
  /**
   * Lấy danh sách thông báo của người dùng (hoặc chế độ quản lý nếu manage = true)
   * @param {Object} params - { page, limit, unreadOnly, keyword, manage }
   */
  async getNotifications(params = {}) {
    const response = await api.get('/notifications', { params });
    return response;
  },

  /**
   * Đánh dấu 1 thông báo là đã đọc (WBS 11.2)
   * @param {number|string} id
   */
  async markAsRead(id) {
    const response = await api.put(`/notifications/${id}/read`);
    return response.data || response;
  },

  /**
   * Đánh dấu tất cả thông báo là đã đọc
   */
  async markAllAsRead() {
    const response = await api.put('/notifications/read-all');
    return response.data || response;
  },

  /**
   * Tạo 1 thông báo mới gửi toàn hệ thống hoặc theo khóa học (Role Admin/Teacher) (WBS 11.3.3)
   * @param {Object} data - { title, content, course_id }
   */
  async createNotification(data) {
    const response = await api.post('/notifications', data);
    return response.data || response;
  },

  /**
   * Sao chép nội dung từ thông báo cũ để tạo nhanh thông báo mới (WBS 11.3.4)
   * @param {number|string} id
   */
  async cloneNotification(id) {
    const response = await api.post(`/notifications/${id}/clone`);
    return response.data || response;
  },

  /**
   * Chỉnh sửa 1 thông báo (WBS 11.4)
   * @param {number|string} id
   * @param {Object} data - { title, content, course_id }
   */
  async updateNotification(id, data) {
    const response = await api.put(`/notifications/${id}`, data);
    return response.data || response;
  },

  /**
   * Xóa 1 thông báo (WBS 11.5)
   * @param {number|string} id
   */
  async deleteNotification(id) {
    const response = await api.delete(`/notifications/${id}`);
    return response.data || response;
  },

  /**
   * Xóa nhiều bài thông báo cùng lúc (WBS 11.6)
   * @param {Array<number>} ids
   */
  async bulkDeleteNotifications(ids) {
    const response = await api.post('/notifications/bulk-delete', { ids });
    return response.data || response;
  },

  /**
   * Lấy cấu hình Đặt lịch nhắc học hàng ngày (WBS 11.7)
   */
  async getStudyReminder() {
    const response = await api.get('/notifications/reminder');
    return response.data || response;
  },

  /**
   * Cập nhật lịch hẹn nhắc học hàng ngày (WBS 11.7.3)
   * @param {Object} data - { reminder_time, is_enabled }
   */
  async upsertStudyReminder(data) {
    const response = await api.post('/notifications/reminder', data);
    return response.data || response;
  },

  /**
   * Thử nghiệm gửi email nhắc học theo giờ hẹn (WBS 11.7.3)
   */
  async sendTestReminder() {
    const response = await api.post('/notifications/reminder/test-send');
    return response.data || response;
  }
};

export default notificationService;
