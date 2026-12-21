import api from './api';

/** API Quản trị tài khoản (chỉ Admin) */
const adminUserApi = {
  /** params: { search, role, status: 'active'|'locked', page, limit } */
  getUsers(params = {}) {
    return api.get('/admin/users', { params });
  },

  getUser(id) {
    return api.get(`/admin/users/${id}`);
  },

  changeRole(id, role) {
    return api.patch(`/admin/users/${id}/role`, { role });
  },

  setActive(id, isActive) {
    return api.patch(`/admin/users/${id}/status`, { is_active: isActive });
  }
};

export default adminUserApi;
