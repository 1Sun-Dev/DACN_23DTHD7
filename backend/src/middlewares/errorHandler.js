/**
 * Middleware xử lý lỗi tập trung chuẩn 4 tham số của Express.
 * Trả về đúng định dạng JSON thống nhất: { success, message, errors }
 */
const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || 'Đã có lỗi xảy ra trên hệ thống!';
  
  // Log lỗi ở môi trường development
  if (process.env.NODE_ENV === 'development') {
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, err);
  }

  const response = {
    success: false,
    message,
    ...(err.errors && { errors: err.errors })
  };

  // Kèm call stack nếu là development và lỗi server 500
  if (process.env.NODE_ENV === 'development' && statusCode === 500) {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
};

/**
 * Middleware bắt lỗi 404 cho các route không tồn tại
 */
const notFoundHandler = (req, res, next) => {
  const error = new Error(`Không tìm thấy đường dẫn: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
};

module.exports = {
  errorHandler,
  notFoundHandler
};
