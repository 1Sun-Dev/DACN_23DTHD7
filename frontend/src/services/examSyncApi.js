import api from './api';

/**
 * API Thu thập & Đồng bộ đề thi (backend: /api/exam-sync, quyền Admin/Teacher).
 * Interceptor của api.js trả về body { success, message, data, pagination? }.
 */
const examSyncApi = {
  /** Tải feed JSON từ EXAM_SOURCE_URL cấu hình trên server và nhập */
  triggerExamSync() {
    return api.post('/exam-sync/trigger', {}, { timeout: 60000 });
  },

  /**
   * Upload HTML study4: details = trang "Đáp án chi tiết" (bắt buộc), result = trang "Kết quả thi" (tùy chọn)
   * @param {{ details: File, result?: File|null }} files
   */
  uploadStudy4Html({ details, result }, onUploadProgress) {
    const form = new FormData();
    form.append('details', details);
    if (result) form.append('result', result);
    return api.post('/exam-sync/upload', form, {
      timeout: 120000,
      // Ghi đè application/json mặc định; axios để trình duyệt tự thêm boundary cho FormData
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress
    });
  },

  // ---- Study4 Worker: tự động lấy đề ----
  getCrawlerHealth(refresh = false) {
    return api.get('/exam-sync/crawler/health', { params: refresh ? { refresh: 1 } : {}, timeout: 70000 });
  },

  getCrawlerCatalog(refresh = false) {
    return api.get('/exam-sync/crawler/catalog', { params: refresh ? { refresh: 1 } : {}, timeout: 100000 });
  },

  /** @param {{ examIds?: string[], limit?: number }} body */
  startCrawlJob(body) {
    return api.post('/exam-sync/crawler/jobs', body, { timeout: 100000 });
  },

  listCrawlJobs(limit = 5) {
    return api.get('/exam-sync/crawler/jobs', { params: { limit } });
  },

  getCrawlJob(id) {
    return api.get(`/exam-sync/crawler/jobs/${id}`, { timeout: 130000 });
  },

  cancelCrawlJob(id) {
    return api.post(`/exam-sync/crawler/jobs/${id}/cancel`);
  },

  getExamSyncLogs(limit = 20) {
    return api.get('/exam-sync/logs', { params: { limit } });
  },

  /** Trạng thái đồng bộ tự động: lịch (EXAM_SYNC_INTERVAL_MINUTES) + webhook */
  getSchedule() {
    return api.get('/exam-sync/schedule');
  },

  /** @param {{ status?: 'all'|'draft'|'published'|'changed', page?: number, limit?: number }} params */
  listSyncedExams(params = {}) {
    return api.get('/exam-sync/exams', { params });
  },

  getSyncedExam(id) {
    return api.get(`/exam-sync/exams/${id}`);
  },

  publishSyncedExam(id) {
    return api.post(`/exam-sync/exams/${id}/publish`);
  },

  unpublishSyncedExam(id) {
    return api.post(`/exam-sync/exams/${id}/unpublish`);
  },

  dismissSourceChange(id) {
    return api.post(`/exam-sync/exams/${id}/dismiss-change`);
  },

  deleteSyncedExam(id) {
    return api.delete(`/exam-sync/exams/${id}`);
  }
};

export default examSyncApi;
export { examSyncApi };
