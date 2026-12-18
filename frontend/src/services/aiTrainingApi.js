import api from './api';

const aiTrainingApi = {
  /** Thống kê dữ liệu Part 5 đã duyệt sẽ dùng để train + trạng thái cấu hình Kaggle */
  getDatasetStats() {
    return api.get('/ai-training/dataset/stats');
  },

  /** Danh sách các lượt train gần đây */
  getRuns() {
    return api.get('/ai-training/runs');
  },

  /** Đọc 1 lượt train; refresh = hỏi lại trạng thái notebook trên Kaggle */
  getRun(id, { refresh = false } = {}) {
    return api.get(`/ai-training/runs/${id}`, { params: refresh ? { refresh: 1 } : {} });
  },

  /** Tạo lượt train: mode 'kaggle' (web tự chạy notebook) hoặc 'manual' (lấy cấu hình dán vào Kaggle) */
  startRun(mode = 'kaggle') {
    return api.post('/ai-training/runs', { mode }, { timeout: 90000 });
  },
};

export default aiTrainingApi;
