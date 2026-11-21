import api from './api';

/**
 * Service gọi API cho Quản lý Hồ sơ cá nhân (WBS 2.5, 2.7, 2.8, 2.11, 7.8, 9.11)
 */
export const profileService = {
  /**
   * Lấy toàn bộ thông tin hồ sơ của người dùng hiện tại
   * @returns {Promise<Object>} { user, learnerProfile, enrolledCourses, examAttempts, certificates }
   */
  async getProfile() {
    const response = await api.get('/profile');
    return response.data || response;
  },

  /**
   * Cập nhật thông tin cá nhân và mục tiêu học tập
   * @param {Object} data - { full_name, phone, daily_goal_minutes, current_level }
   * @returns {Promise<Object>}
   */
  async updateProfile(data) {
    const response = await api.put('/profile', data);
    return response.data || response;
  },

  /**
   * Tải lên ảnh đại diện mới
   * @param {FormData} formData - Chứa file ảnh trong field 'avatar'
   * @returns {Promise<Object>} { avatar_url }
   */
  async uploadAvatar(formData) {
    const response = await api.post('/profile/avatar', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return response.data || response;
  },

  /**
   * Thay đổi mật khẩu người dùng
   * @param {Object} data - { currentPassword, newPassword }
   * @returns {Promise<Object>}
   */
  async changePassword(data) {
    const response = await api.put('/profile/change-password', data);
    return response;
  }
};

export default profileService;
