import api from './api';

/** Số liệu trang làm việc (Admin + Giáo viên) */
const adminDashboardApi = {
  get() {
    return api.get('/admin/dashboard');
  }
};

export default adminDashboardApi;
