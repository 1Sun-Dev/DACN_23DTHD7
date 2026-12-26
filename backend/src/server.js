const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
dotenv.config();

const app = require('./app');
const { testConnection } = require('./config/db');
const examSyncScheduler = require('./jobs/examSyncScheduler');
const examCrawlPoller = require('./jobs/examCrawlPoller');

const PORT = process.env.PORT || 5000;

// Tự động khởi tạo toàn bộ các thư mục con trong uploads/ khi khởi động server (đặc biệt cần thiết trên Cloud như Render)
const ensureUploadDirs = () => {
  const uploadSubDirs = [
    'thumbnails',
    'media',
    'documents',
    'vocab-images',
    'vocab-audio',
    'speaking-submissions',
    'discussions',
    'avatars',
    'temp'
  ];

  const uploadsRoot = path.join(__dirname, '../uploads');
  uploadSubDirs.forEach((subDir) => {
    const fullPath = path.join(uploadsRoot, subDir);
    if (!fs.existsSync(fullPath)) {
      fs.mkdirSync(fullPath, { recursive: true });
    }
  });
};

const startServer = async () => {
  // Đảm bảo tất cả thư mục upload tồn tại
  ensureUploadDirs();

  // Thử kết nối kiểm tra CSDL MySQL
  await testConnection();

  const server = app.listen(PORT, () => {
    console.log(`🚀 [Server] Backend server đang chạy tại: http://localhost:${PORT}`);
    console.log(`🩺 [Health Check] http://localhost:${PORT}/api/health`);
    examSyncScheduler.start();
    examCrawlPoller.start();
  });

  // Xử lý unhandled promise rejections
  process.on('unhandledRejection', (err) => {
    console.error('💥 [Unhandled Rejection]:', err);
    server.close(() => process.exit(1));
  });
};

startServer();
