const jwt = require('jsonwebtoken');

/**
 * Middleware xác thực JWT Token từ Header Authorization
 */
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers.Authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Vui lòng đăng nhập để thực hiện thao tác này'
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
    req.user = decoded;
    next();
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
};

/**
 * Middleware xác thực tùy chọn (Optional): nếu có Token thì giải mã, không có thì bỏ qua
 */
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers.Authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
    req.user = decoded;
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
  authorizeRoles
};
