import api from './api';

const examSyncApi = {
  /**
   * Kích hoạt kiểm tra & tải đề thi mới thủ công ngay lập tức
   */
  triggerExamSync(payload = {}) {
    return api.post('/exam-sync/trigger', payload, {
      timeout: 30000,
    });
  },

  /**
   * Lấy lịch sử đồng bộ đề thi từ bảng exam_sync_logs
   */
  getExamSyncLogs(limit = 20) {
    return api.get('/exam-sync/logs', {
      params: { limit },
    });
  },
};

export default examSyncApi;
export { examSyncApi };
