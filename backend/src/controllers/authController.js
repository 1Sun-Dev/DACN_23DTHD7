const authService = require('../services/authService');

/**
 * Controller xử lý Đăng ký tài khoản mới (WBS 2.2)
 * Method: POST /api/auth/register
 */
const register = async (req, res, next) => {
  try {
    const { username, email, password, role } = req.body;

    // 1. Kiểm tra tính hợp lệ của dữ liệu đầu vào (Input Validation)
    const errors = [];

    if (!username || typeof username !== 'string' || username.trim().length === 0) {
      errors.push({ field: 'username', message: 'Tên người dùng không được để trống' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || typeof email !== 'string' || !emailRegex.test(email.trim())) {
      errors.push({ field: 'email', message: 'Email không đúng định dạng hợp lệ' });
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      errors.push({ field: 'password', message: 'Mật khẩu phải chứa ít nhất 6 ký tự' });
    }

    if (errors.length > 0) {
      const error = new Error('Dữ liệu đầu vào không hợp lệ');
      error.statusCode = 400;
      error.errors = errors;
      return next(error);
    }

    // 2. Gọi tầng Service thực hiện nghiệp vụ đăng ký và lưu CSDL
    const newUser = await authService.register({
      username,
      email,
      password,
      role
    });

    // 3. Trả về HTTP 201 Created theo đúng chuẩn định dạng JSON thống nhất
    return res.status(201).json({
      success: true,
      message: 'Đăng ký tài khoản thành công!',
      data: {
        user: newUser
      }
    });
  } catch (error) {
    // Chuyển toàn bộ lỗi về Error-Handling Middleware tập trung
    next(error);
  }
};

/**
 * Controller xử lý Đăng nhập hệ thống (WBS 2.3)
 * Method: POST /api/auth/login
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // 1. Kiểm tra tính hợp lệ của dữ liệu đầu vào
    const errors = [];

    if (!email || typeof email !== 'string' || email.trim().length === 0) {
      errors.push({ field: 'email', message: 'Vui lòng nhập địa chỉ email' });
    }

    if (!password || typeof password !== 'string' || password.length === 0) {
      errors.push({ field: 'password', message: 'Vui lòng nhập mật khẩu' });
    }

    if (errors.length > 0) {
      const error = new Error('Vui lòng cung cấp đầy đủ thông tin đăng nhập');
      error.statusCode = 400;
      error.errors = errors;
      return next(error);
    }

    // 2. Gọi tầng Service thực hiện xác thực và sinh JWT Token
    const result = await authService.login({
      email,
      password
    });

    // 3. Trả về HTTP 200 OK kèm thông tin user và JWT Token
    return res.status(200).json({
      success: true,
      message: 'Đăng nhập thành công!',
      data: result
    });
  } catch (error) {
    // Chuyển toàn bộ lỗi về Error-Handling Middleware tập trung
    next(error);
  }
};

/**
 * Đăng nhập / đăng ký bằng Google
 * Method: POST /api/auth/google  Body: { credential } (ID token từ Google Identity Services)
 */
const googleLogin = async (req, res, next) => {
  try {
    const { credential } = req.body || {};
    if (!credential || typeof credential !== 'string' || credential.length > 4096) {
      const error = new Error('Thiếu thông tin đăng nhập Google');
      error.statusCode = 400;
      return next(error);
    }

    const result = await authService.loginWithGoogle(credential);
    return res.status(200).json({
      success: true,
      message: result.isNewUser ? 'Đăng ký bằng Google thành công!' : 'Đăng nhập thành công!',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  googleLogin
};
