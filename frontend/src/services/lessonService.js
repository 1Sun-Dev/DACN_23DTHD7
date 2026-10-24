import api from './api';

/**
 * Service gọi API cho Phân hệ 4.0: Quản lý bài giảng & Ghi chú bài học
 */
export const lessonService = {
  /**
   * Lấy danh sách bài giảng theo khóa học (WBS 4.2)
   */
  async getLessonsByCourse(courseId) {
    const response = await api.get(`/courses/${courseId}/lessons`);
    return response.data || response;
  },

  /**
   * Xem nội dung chi tiết 1 bài giảng (WBS 4.3)
   */
  async getLessonById(id) {
    const response = await api.get(`/lessons/${id}`);
    return response.data || response;
  },

  /**
   * Thêm bài giảng mới kèm upload video/audio/tài liệu (WBS 4.4)
   * @param {FormData} formData
   */
  async createLesson(formData) {
    const response = await api.post('/lessons', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return response.data || response;
  },

  /**
   * Chỉnh sửa bài giảng (WBS 4.5)
   * @param {number|string} id
   * @param {FormData|Object} data
   */
  async updateLesson(id, data) {
    const isFormData = data instanceof FormData;
    const response = await api.put(`/lessons/${id}`, data, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {}
    });
    return response.data || response;
  },

  /**
   * Xóa 1 bài giảng (WBS 4.6)
   */
  async deleteLesson(id) {
    const response = await api.delete(`/lessons/${id}`);
    return response;
  },

  /**
   * Xóa nhiều bài giảng (WBS 4.7)
   */
  async bulkDeleteLessons(ids) {
    const response = await api.post('/lessons/bulk-delete', { ids });
    return response.data || response;
  },

  /**
   * Lấy URL download tài liệu đính kèm (WBS 4.8)
   */
  getAttachmentDownloadUrl(id) {
    const backendBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
    return `${backendBase}/lessons/${id}/download`;
  },

  // =========================================================================
  // GHI CHÚ BÀI HỌC (LESSON NOTES - WBS 4.9 -> 4.11)
  // =========================================================================

  /**
   * Lấy danh sách ghi chú của học viên trong bài giảng (WBS 4.9)
   */
  async getLessonNotes(lessonId) {
    const response = await api.get(`/lessons/${lessonId}/notes`);
    return response.data || response;
  },

  /**
   * Tạo ghi chú mới kèm mốc thời gian video (WBS 4.9)
   */
  async createLessonNote(lessonId, { videoTimestampSeconds, noteContent }) {
    const response = await api.post(`/lessons/${lessonId}/notes`, {
      videoTimestampSeconds,
      noteContent
    });
    return response.data || response;
  },

  /**
   * Chỉnh sửa ghi chú (WBS 4.10)
   */
  async updateLessonNote(noteId, noteContent) {
    const response = await api.put(`/notes/${noteId}`, { noteContent });
    return response.data || response;
  },

  /**
   * Xóa ghi chú (WBS 4.11)
   */
  async deleteLessonNote(noteId) {
    const response = await api.delete(`/notes/${noteId}`);
    return response;
  }
};

export default lessonService;
