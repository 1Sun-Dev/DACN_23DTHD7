const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

/*
 * Trạng thái tài khoản lấy từ DB ở mỗi request (cache ngắn), để Admin khóa tài khoản hoặc
 * đổi vai trò là có hiệu lực ngay – không phải chờ JWT cũ (7 ngày) hết hạn.
 */
const ACCOUNT_CACHE_TTL_MS = 15000;
const accountCache = new Map();

const defaultAccountLookup = async (userId) => {
  const [rows] = await pool.execute('SELECT role, is_active FROM users WHERE id = ? LIMIT 1', [userId]);
  return rows[0] || null;
};
let accountLookup = defaultAccountLookup;

/** Test thay nguồn tra cứu (vd. trả { is_active: 1 } để giữ role trong token). Gọi không tham số để trả lại DB. */
const setAccountLookup = (fn) => {
  accountLookup = fn || defaultAccountLookup;
  accountCache.clear();
};

/** Xóa cache của 1 tài khoản – gọi ngay sau khi Admin khóa/mở khóa/đổi vai trò. */
const invalidateAccount = (userId) => accountCache.delete(Number(userId));

const getAccountState = async (userId) => {
  const id = Number(userId);
  const hit = accountCache.get(id);
  if (hit && hit.expires > Date.now()) return hit.state;
  const state = await accountLookup(id);
  accountCache.set(id, { state, expires: Date.now() + ACCOUNT_CACHE_TTL_MS });
  return state;
};

/**
 * Áp trạng thái DB lên payload JWT. Trả về lỗi { status, message, code } nếu không được dùng tiếp.
 */
const applyAccountState = async (decoded) => {
  const state = await getAccountState(decoded.userId);
  if (!state) {
    return { status: 401, code: 'ACCOUNT_NOT_FOUND', message: 'Tài khoản không còn tồn tại, vui lòng đăng nhập lại' };
  }
  if (!state.is_active) {
    return { status: 403, code: 'ACCOUNT_LOCKED', message: 'Tài khoản đã bị tạm khóa, vui lòng liên hệ quản trị viên' };
  }
  if (state.role) decoded.role = state.role;
  return null;
};

/**
 * Middleware xác thực JWT Token từ Header Authorization
 */
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers.Authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Vui lòng đăng nhập để thực hiện thao tác này'
    });
  }

  const token = authHeader.split(' ')[1];

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
  } catch (error) {
    let message = 'Mã xác thực không hợp lệ';
    if (error.name === 'TokenExpiredError') {
      message = 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại';
    }
    return res.status(401).json({
      success: false,
      message
    });
  }

  try {
    const denied = await applyAccountState(decoded);
    if (denied) {
      return res.status(denied.status).json({ success: false, code: denied.code, message: denied.message });
    }
  } catch (err) {
    return next(err);
  }
  req.user = decoded;
  return next();
};

/**
 * Middleware xác thực tùy chọn (Optional): nếu có Token thì giải mã, không có thì bỏ qua
 */
const optionalAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers.Authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
    // Tài khoản bị khóa / đã xóa được coi như khách
    req.user = (await applyAccountState(decoded)) ? null : decoded;
  } catch {
    req.user = null;
  }
  next();
};

/**
 * Middleware phân quyền theo danh sách Role được phép truy cập
 * Ví dụ sử dụng: authorizeRoles('Admin', 'Teacher')
 */
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Chưa xác thực người dùng'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền thực hiện hành động này'
      });
    }

    next();
  };
};

module.exports = {
  verifyToken,
  optionalAuth,
  authorizeRoles,
  invalidateAccount,
  setAccountLookup
};
