const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userModel = require('../models/userModel');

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

  // 4. Tạo JWT Token có thời hạn 7 ngày
  const secretKey = process.env.JWT_SECRET || 'default_secret_key';
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';

  const token = jwt.sign(
    {
      userId: user.id,
      email: user.email,
      role: user.role
    },
    secretKey,
    { expiresIn }
  );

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

module.exports = {
  register,
  login
};
