const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const fs = require('fs');
const path = require('path');

const authRoutes = require('./routes/authRoutes');
const courseRoutes = require('./routes/courseRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const vocabRoutes = require('./routes/vocabRoutes');
const examRoutes = require('./routes/examRoutes');
const examSyncRoutes = require('./routes/examSyncRoutes');
const aiQuestionRoutes = require('./routes/aiQuestionRoutes');
const aiTrainingRoutes = require('./routes/aiTrainingRoutes');
const adminUserRoutes = require('./routes/adminUserRoutes');
const adminDashboardRoutes = require('./routes/adminDashboardRoutes');
const submissionRoutes = require('./routes/submissionRoutes');
const gradeRoutes = require('./routes/gradeRoutes');
const discussionRoutes = require('./routes/discussionRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const profileRoutes = require('./routes/profileRoutes');
const { errorHandler, notFoundHandler } = require('./middlewares/errorHandler');

const app = express();

// 1. Cấu hình Bảo mật và Logging
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
// Thiết lập danh sách các domain được phép truy cập (Localhost & Cloud)
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:4173'
];

const envFrontendUrls = process.env.FRONTEND_URL || process.env.CLIENT_URL;
if (envFrontendUrls) {
  envFrontendUrls.split(',').forEach((url) => {
    const trimmed = url.trim();
    if (trimmed && !allowedOrigins.includes(trimmed)) {
      allowedOrigins.push(trimmed);
    }
  });
}

app.use(cors({
  origin: (origin, callback) => {
    // Cho phép các request không có header origin (ví dụ curl, Postman, server-to-server)
    if (!origin) return callback(null, true);

    // Cho phép nếu nằm trong danh sách whitelist hoặc là domain của Vercel (*.vercel.app) hoặc localhost bất kỳ port nào
    const isVercelDomain = origin.endsWith('.vercel.app');
    const isLocalhost = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (allowedOrigins.includes(origin) || isVercelDomain || isLocalhost) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked: Origin ${origin} is not allowed`));
  },
  credentials: true
}));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// 2. Parser Body
// Đề full test (200 câu + đoạn văn) vượt giới hạn mặc định 100kb -> nới riêng cho endpoint nhập đề
app.use('/api/exam-sync/import', express.json({ limit: '10mb' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 3. Static Files (Uploads)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// 4. Route kiểm tra trạng thái hoạt động của hệ thống
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Chào mừng bạn đến với Website Học Tiếng Anh API (English Learning Platform)',
    healthCheck: '/api/health',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Backend API đang hoạt động bình thường',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// Route công khai tạm thời giả lập nguồn đề thi từ xa để test Auto-Sync Exam
app.get('/api/mock-remote/exams', (req, res, next) => {
  try {
    const feedPath = path.join(__dirname, 'mocks/remoteExamsFeed.json');
    const feedData = JSON.parse(fs.readFileSync(feedPath, 'utf-8'));
    return res.status(200).json(feedData);
  } catch (err) {
    return next(err);
  }
});

// 5. Đăng ký các Route nghiệp vụ với tiền tố /api
app.use('/api', authRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api', lessonRoutes);
app.use('/api/vocabularies', vocabRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/exam-sync', examSyncRoutes);
app.use('/api/ai-questions', aiQuestionRoutes);
app.use('/api/ai-training', aiTrainingRoutes);
app.use('/api/admin/users', adminUserRoutes);
app.use('/api/admin/dashboard', adminDashboardRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api/grades', gradeRoutes);
app.use('/api', discussionRoutes);
app.use('/api/discussions', discussionRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/profile', profileRoutes);

// 6. Bắt route không tồn tại (404)
app.use(notFoundHandler);

// 7. Middleware xử lý lỗi tập trung (Centralized Error Handler)
app.use(errorHandler);

module.exports = app;
