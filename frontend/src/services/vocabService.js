import api from './api';

/**
 * Service kết nối toàn bộ API của Phân hệ 5.0: Quản lý từ vựng & Flashcard
 */
const vocabService = {
  /**
   * Lấy danh sách từ vựng kèm lọc theo chủ đề, tìm kiếm và trạng thái (WBS 5.2, 5.10)
   */
  async getVocabularies(params = {}) {
    const res = await api.get('/vocabularies', { params });
    return res.data;
  },

  /**
   * Lấy chi tiết 1 từ vựng theo ID
   */
  async getVocabById(id) {
    const res = await api.get(`/vocabularies/${id}`);
    return res.data;
  },

  /**
   * Thêm mới 1 từ vựng kèm ảnh và audio (WBS 5.3)
   */
  async createVocab(formData) {
    const res = await api.post('/vocabularies', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return res.data;
  },

  /**
   * Cập nhật thông tin từ vựng (WBS 5.5)
   */
  async updateVocab(id, formData) {
    const res = await api.put(`/vocabularies/${id}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return res.data;
  },

  /**
   * Xóa 1 từ vựng (WBS 5.6)
   */
  async deleteVocab(id) {
    return await api.delete(`/vocabularies/${id}`);
  },

  /**
   * Xóa nhiều từ vựng cùng lúc (WBS 5.7)
   */
  async bulkDeleteVocab(ids) {
    const res = await api.post('/vocabularies/bulk-delete', { ids });
    return res.data;
  },

  /**
   * Import danh sách từ vựng từ file Excel (.xlsx, .xls, .csv) (WBS 5.4)
   */
  async importExcel(formData) {
    const res = await api.post('/vocabularies/import-excel', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return res.data;
  },

  /**
   * Học viên đánh dấu trạng thái ghi nhớ từ vựng ('mastered' / 'need_review') (WBS 5.9)
   */
  async markStatus(id, status) {
    const res = await api.post(`/vocabularies/${id}/mark-status`, { status });
    return res.data;
  }
};

export default vocabService;
