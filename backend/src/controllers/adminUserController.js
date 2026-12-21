const adminUserService = require('../services/adminUserService');

const ROLE_LABEL = { Admin: 'Quản trị viên', Teacher: 'Giáo viên', Learner: 'Học viên' };

const wrap = (fn) => async (req, res, next) => {
  try {
    return await fn(req, res);
  } catch (err) {
    return next(err);
  }
};

/**
 * Controller Quản trị tài khoản người dùng (chỉ Admin).
 */
const adminUserController = {
  /** GET /api/admin/users?search=&role=&status=active|locked&page=&limit= */
  listUsers: wrap(async (req, res) => {
    res.json({ success: true, data: await adminUserService.listUsers(req.query) });
  }),

  /** GET /api/admin/users/:id */
  getUser: wrap(async (req, res) => {
    res.json({ success: true, data: await adminUserService.getUser(Number(req.params.id)) });
  }),

  /** PATCH /api/admin/users/:id/role  { role } */
  changeRole: wrap(async (req, res) => {
    const user = await adminUserService.changeRole(req.user.userId, Number(req.params.id), req.body?.role);
    res.json({ success: true, message: `Đã đổi vai trò của ${user.username} thành ${ROLE_LABEL[user.role] || user.role}`, data: user });
  }),

  /** PATCH /api/admin/users/:id/status  { is_active } */
  setStatus: wrap(async (req, res) => {
    const user = await adminUserService.setActive(req.user.userId, Number(req.params.id), req.body?.is_active);
    res.json({
      success: true,
      message: user.is_active ? `Đã mở khóa tài khoản ${user.username}` : `Đã khóa tài khoản ${user.username}`,
      data: user
    });
  })
};

module.exports = adminUserController;
