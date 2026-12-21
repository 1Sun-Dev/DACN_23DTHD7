import api from './api';

/**
 * Service gọi API cho Phân hệ 3.0: Quản lý khóa học
 */
export const courseService = {
  /**
   * Lấy danh sách khóa học kèm tìm kiếm, lọc và phân trang
   * @param {Object} params - { keyword, level, page, limit, includeUnpublished }
   */
  async getCourses(params = {}) {
    const response = await api.get('/courses', { params });
    return response;
  },

  /**
   * Lấy chi tiết một khóa học kèm topics và lessons
   * @param {number|string} id
   */
  async getCourseById(id) {
    const response = await api.get(`/courses/${id}`);
    return response.data || response;
  },

  /**
   * Thêm khóa học mới (kèm file ảnh bìa qua FormData)
   * @param {FormData} formData
   */
  async createCourse(formData) {
    const response = await api.post('/courses', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return response.data || response;
  },

  /**
   * Cập nhật thông tin khóa học
   * @param {number|string} id
   * @param {FormData|Object} data
   */
  async updateCourse(id, data) {
    const isFormData = data instanceof FormData;
    const response = await api.put(`/courses/${id}`, data, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {}
    });
    return response.data || response;
  },

  /**
   * Xóa một khóa học
   * @param {number|string} id
   */
  async deleteCourse(id) {
    const response = await api.delete(`/courses/${id}`);
    return response;
  },

  /**
   * Xóa nhiều khóa học theo danh sách ID
   * @param {Array<number>} ids
   */
  async bulkDeleteCourses(ids) {
    const response = await api.post('/courses/bulk-delete', { ids });
    return response.data || response;
  },

  /**
   * Admin phân công giáo viên phụ trách khóa học
   */
  async assignTeacher(courseId, teacherId) {
    const response = await api.post(`/courses/${courseId}/teachers`, { teacherId });
    return response.data || response;
  },

  /**
   * Admin bỏ phân công giáo viên khỏi khóa học
   */
  async unassignTeacher(courseId, teacherId) {
    const response = await api.delete(`/courses/${courseId}/teachers/${teacherId}`);
    return response.data || response;
  },

  /**
   * Học viên đăng ký ghi danh vào khóa học
   * @param {number|string} courseId
   */
  async enrollCourse(courseId) {
    const response = await api.post(`/courses/${courseId}/enroll`);
    return response.data || response;
  },

  /**
   * Lấy danh sách khóa học đã ghi danh của học viên
   */
  async getMyCourses() {
    const response = await api.get('/courses/my-courses');
    return response.data || response;
  }
};

export default courseService;
