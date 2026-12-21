const adminUserModel = require('../models/adminUserModel');
const courseTeacherModel = require('../models/courseTeacherModel');
const { invalidateAccount } = require('../middlewares/authMiddleware');

const ROLES = ['Admin', 'Teacher', 'Learner'];
const MAX_LIMIT = 100;

const httpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const toInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const normalizeUser = (u) => {
  if (!u) return u;
  const out = { ...u, is_active: Boolean(u.is_active), has_google: Boolean(u.has_google) };
  if (u.enrolled_count !== undefined) out.enrolled_count = Number(u.enrolled_count);
  if (u.teaching_count !== undefined) out.teaching_count = Number(u.teaching_count);
  return out;
};

const loadTarget = async (id) => {
  const user = await adminUserModel.findUser(id);
  if (!user) throw httpError('Không tìm thấy tài khoản', 404);
  return user;
};

/** Không để hệ thống mất Admin đang hoạt động cuối cùng */
const ensureNotLastAdmin = async (user, action) => {
  if (user.role === 'Admin' && user.is_active && (await adminUserModel.countActiveAdmins()) <= 1) {
    throw httpError(`Không thể ${action} Quản trị viên đang hoạt động cuối cùng`, 409);
  }
};

/**
 * Nghiệp vụ Quản trị tài khoản: xem, phân quyền, khóa / mở khóa.
 * Không cho xóa tài khoản (dữ liệu học tập xóa theo dây chuyền) – dùng khóa thay thế.
 */
const adminUserService = {
  ROLES,

  async listUsers(query = {}) {
    const page = toInt(query.page, 1);
    const limit = Math.min(toInt(query.limit, 20), MAX_LIMIT);
    const search = typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
    const role = ROLES.includes(query.role) ? query.role : undefined;
    const status = ['active', 'locked'].includes(query.status) ? query.status : undefined;

    const [{ rows, total }, stats] = await Promise.all([
      adminUserModel.listUsers({ search, role, status, page, limit }),
      adminUserModel.getStats()
    ]);
    return {
      users: rows.map(normalizeUser),
      pagination: { page, limit, totalCount: total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      stats
    };
  },

  async getUser(id) {
    const user = await loadTarget(id);
    const [activity, enrolledCourses, teachingCourses] = await Promise.all([
      adminUserModel.getActivity(id),
      adminUserModel.listEnrollments(id),
      // Học viên không phụ trách khóa nào; vẫn trả mảng rỗng để giao diện đơn giản
      user.role === 'Learner' ? [] : courseTeacherModel.listCoursesOfTeacher(id)
    ]);
    return { ...normalizeUser(user), activity, enrolledCourses, teachingCourses };
  },

  async changeRole(actorId, id, role) {
    if (!ROLES.includes(role)) throw httpError(`Vai trò không hợp lệ, phải là: ${ROLES.join(', ')}`, 400);
    if (Number(actorId) === Number(id)) throw httpError('Bạn không thể tự đổi vai trò của chính mình', 409);
    const user = await loadTarget(id);
    if (user.role === role) return normalizeUser(user);
    if (user.role === 'Admin') await ensureNotLastAdmin(user, 'hạ quyền');

    await adminUserModel.updateRole(id, role);
    invalidateAccount(id);
    return normalizeUser(await adminUserModel.findUser(id));
  },

  async setActive(actorId, id, isActive) {
    if (typeof isActive !== 'boolean') throw httpError('is_active phải là true hoặc false', 400);
    if (Number(actorId) === Number(id)) throw httpError('Bạn không thể tự khóa / mở khóa tài khoản của chính mình', 409);
    const user = await loadTarget(id);
    if (Boolean(user.is_active) === isActive) return normalizeUser(user);
    if (!isActive) await ensureNotLastAdmin(user, 'khóa');

    await adminUserModel.updateActive(id, isActive);
    invalidateAccount(id);
    return normalizeUser(await adminUserModel.findUser(id));
  }
};

module.exports = adminUserService;
