const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const userModel = require('../models/userModel');
const googleAuth = require('./googleAuth');

const httpError = (message, statusCode) => Object.assign(new Error(message), { statusCode });

/** Tạo JWT + dữ liệu user trả về cho client (dùng chung cho đăng nhập mật khẩu và Google) */
const buildAuthResult = (user) => {
  const secretKey = process.env.JWT_SECRET || 'default_secret_key';
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
  const token = jwt.sign({ userId: user.id, email: user.email, role: user.role }, secretKey, { expiresIn });
  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      avatar_url: user.avatar_url
    },
    token
  };
};

/**
 * Xử lý logic đăng ký tài khoản mới (WBS 2.2)
 * @param {Object} registerData
 * @param {string} registerData.username
 * @param {string} registerData.email
 * @param {string} registerData.password
 * @param {string} [registerData.role='Learner']
 * @returns {Promise<Object>} Thông tin người dùng sau khi tạo (không kèm password_hash)
 */
const register = async ({ username, email, password, role = 'Learner' }) => {
  // 1. Kiểm tra email đã tồn tại trong CSDL chưa
  const existingUser = await userModel.findByEmail(email);
  if (existingUser) {
    const error = new Error('Email này đã được đăng ký trên hệ thống');
    error.statusCode = 409;
    throw error;
  }

  // 2. Mã hóa mật khẩu với salt rounds = 10
  const saltRounds = 10;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  // 3. Chuẩn hóa Role (mặc định là 'Learner' nếu không truyền hoặc không hợp lệ)
  const validRoles = ['Admin', 'Teacher', 'Learner'];
  const userRole = validRoles.includes(role) ? role : 'Learner';

  // 4. Lưu user vào bảng users và learner_profiles thông qua Model
  const newUser = await userModel.createUser({
    username: username.trim(),
    email: email.trim().toLowerCase(),
    passwordHash,
    role: userRole
  });

  return newUser;
};

/**
 * Xử lý logic đăng nhập hệ thống (WBS 2.3)
 * @param {Object} loginData
 * @param {string} loginData.email
 * @param {string} loginData.password
 * @returns {Promise<Object>} Thông tin user và JWT Token
 */
const login = async ({ email, password }) => {
  const normalizedEmail = email.trim().toLowerCase();

  // 1. Tìm user theo email
  const user = await userModel.findByEmail(normalizedEmail);
  if (!user) {
    const error = new Error('Email hoặc mật khẩu không chính xác');
    error.statusCode = 401;
    throw error;
  }

  // 2. Kiểm tra tài khoản có bị khóa không
  if (!user.is_active) {
    const error = new Error('Tài khoản đã bị tạm khóa, vui lòng liên hệ quản trị viên');
    error.statusCode = 403;
    throw error;
  }

  // 3. So khớp mật khẩu với bcrypt
  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    const error = new Error('Email hoặc mật khẩu không chính xác');
    error.statusCode = 401;
    throw error;
  }

  // 4. Tạo JWT Token
  return buildAuthResult(user);
};

/**
 * Đăng nhập / đăng ký bằng tài khoản Google.
 * 1. Đã có user với google_id -> đăng nhập.
 * 2. Chưa có nhưng email (đã được Google xác minh) trùng tài khoản đăng ký thường -> liên kết rồi đăng nhập.
 * 3. Chưa có -> tạo tài khoản Learner mới (mật khẩu ngẫu nhiên không dùng được; đăng nhập bằng Google).
 * @param {string} credential - ID token từ Google Identity Services
 * @returns {Promise<{ user: object, token: string, isNewUser: boolean }>}
 */
const loginWithGoogle = async (credential) => {
  if (!googleAuth.isConfigured()) {
    throw httpError('Máy chủ chưa cấu hình đăng nhập Google (GOOGLE_CLIENT_ID)', 503);
  }

  let payload;
  try {
    payload = await googleAuth.verifyIdToken(credential);
  } catch {
    throw httpError('Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn, vui lòng thử lại', 401);
  }

  const googleId = payload?.sub ? String(payload.sub) : null;
  const email = String(payload?.email || '').trim().toLowerCase();
  if (!googleId || !email) {
    throw httpError('Không lấy được thông tin tài khoản Google', 401);
  }
  if (payload.email_verified !== true && payload.email_verified !== 'true') {
    throw httpError('Email Google chưa được xác minh', 403);
  }

  const picture = typeof payload.picture === 'string' && payload.picture.length <= 255 ? payload.picture : null;
  let isNewUser = false;

  let user = await userModel.findByGoogleId(googleId);
  if (!user) {
    const byEmail = await userModel.findByEmail(email);
    if (byEmail) {
      if (byEmail.google_id && byEmail.google_id !== googleId) {
        throw httpError('Email này đã liên kết với một tài khoản Google khác', 409);
      }
      await userModel.linkGoogleId(byEmail.id, googleId, picture);
      user = await userModel.findByEmail(email);
    } else {
      const baseName = String(payload.name || email.split('@')[0]).trim() || 'Học viên';
      // Mật khẩu ngẫu nhiên: tài khoản Google không đăng nhập bằng mật khẩu
      const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
      try {
        await userModel.createUser({
          username: baseName.slice(0, 50),
          email,
          passwordHash,
          role: 'Learner',
          googleId,
          avatarUrl: picture
        });
        isNewUser = true;
      } catch (err) {
        // 2 request đăng nhập Google song song cho cùng tài khoản -> request sau dùng user đã tạo
        if (err.code !== 'ER_DUP_ENTRY') throw err;
      }
      user = await userModel.findByGoogleId(googleId);
    }
  }

  if (!user) throw httpError('Không thể đăng nhập bằng Google, vui lòng thử lại', 500);
  if (!user.is_active) {
    throw httpError('Tài khoản đã bị tạm khóa, vui lòng liên hệ quản trị viên', 403);
  }

  return { ...buildAuthResult(user), isNewUser };
};

module.exports = {
  register,
  login,
  loginWithGoogle
};
