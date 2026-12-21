const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { withPersist } = require('../utils/fileStorage');

// Đảm bảo các thư mục upload tồn tại
const directories = {
  thumbnails: path.join(__dirname, '../../uploads/thumbnails'),
  media: path.join(__dirname, '../../uploads/media'),
  documents: path.join(__dirname, '../../uploads/documents'),
  vocabImages: path.join(__dirname, '../../uploads/vocab-images'),
  vocabAudio: path.join(__dirname, '../../uploads/vocab-audio'),
  temp: path.join(__dirname, '../../uploads/temp'),
  speakingSubmissions: path.join(__dirname, '../../uploads/speaking-submissions'),
  discussions: path.join(__dirname, '../../uploads/discussions'),
  avatars: path.join(__dirname, '../../uploads/avatars')
};

Object.values(directories).forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// 1. Cấu hình lưu trữ ảnh bìa khóa học
const thumbnailStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, directories.thumbnails);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `course-${uniqueSuffix}${ext}`);
  }
});

const thumbnailFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|webp/;
  const mimeMatch = allowedTypes.test(file.mimetype);
  const extMatch = allowedTypes.test(path.extname(file.originalname).toLowerCase());

  if (mimeMatch && extMatch) {
    return cb(null, true);
  }

  const error = new Error('Chỉ cho phép tải lên file ảnh định dạng: JPG, PNG, WEBP!');
  error.statusCode = 400;
  return cb(error, false);
};

const uploadThumbnail = multer({
  storage: thumbnailStorage,
  fileFilter: thumbnailFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB
  }
});

// 2. Cấu hình lưu trữ file đa phương tiện và tài liệu bài giảng (WBS 4.4.4)
const lessonStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'attachment') {
      cb(null, directories.documents);
    } else {
      // video hoặc audio
      cb(null, directories.media);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const prefix = file.fieldname;
    cb(null, `${prefix}-${uniqueSuffix}${ext}`);
  }
});

const lessonFileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();

  if (file.fieldname === 'video') {
    const videoExts = ['.mp4', '.mkv', '.webm', '.mov', '.avi'];
    if (videoExts.includes(ext) || file.mimetype.startsWith('video/')) {
      return cb(null, true);
    }
    const err = new Error('File video không hợp lệ. Cho phép: MP4, WEBM, MKV, MOV');
    err.statusCode = 400;
    return cb(err, false);
  }

  if (file.fieldname === 'audio') {
    const audioExts = ['.mp3', '.wav', '.m4a', '.ogg', '.aac'];
    if (audioExts.includes(ext) || file.mimetype.startsWith('audio/')) {
      return cb(null, true);
    }
    const err = new Error('File audio không hợp lệ. Cho phép: MP3, WAV, M4A, OGG');
    err.statusCode = 400;
    return cb(err, false);
  }

  if (file.fieldname === 'attachment') {
    const docExts = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt'];
    if (docExts.includes(ext) || file.mimetype === 'application/pdf') {
      return cb(null, true);
    }
    const err = new Error('Tài liệu đính kèm không hợp lệ. Cho phép: PDF, DOC, DOCX, PPT, TXT');
    err.statusCode = 400;
    return cb(err, false);
  }

  cb(null, true);
};

// Multer cho bài giảng hỗ trợ tới 100MB cho video/audio
const uploadLessonFiles = multer({
  storage: lessonStorage,
  fileFilter: lessonFileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024 // 100MB
  }
});

// 3. Cấu hình lưu trữ ảnh và âm thanh từ vựng (WBS 5.3)
const vocabStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'image') {
      cb(null, directories.vocabImages);
    } else if (file.fieldname === 'audio') {
      cb(null, directories.vocabAudio);
    } else {
      cb(null, directories.temp);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `vocab-${file.fieldname}-${uniqueSuffix}${ext}`);
  }
});

const vocabFileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();

  if (file.fieldname === 'image') {
    const allowedImages = ['.jpg', '.jpeg', '.png', '.webp'];
    if (allowedImages.includes(ext) || file.mimetype.startsWith('image/')) {
      return cb(null, true);
    }
    const err = new Error('Ảnh từ vựng không hợp lệ. Cho phép: JPG, PNG, WEBP');
    err.statusCode = 400;
    return cb(err, false);
  }

  if (file.fieldname === 'audio') {
    const allowedAudio = ['.mp3', '.wav', '.m4a', '.ogg', '.aac'];
    if (allowedAudio.includes(ext) || file.mimetype.startsWith('audio/')) {
      return cb(null, true);
    }
    const err = new Error('Âm thanh phát âm không hợp lệ. Cho phép: MP3, WAV, M4A, OGG');
    err.statusCode = 400;
    return cb(err, false);
  }

  cb(null, true);
};

const uploadVocabFiles = multer({
  storage: vocabStorage,
  fileFilter: vocabFileFilter,
  limits: {
    fileSize: 20 * 1024 * 1024 // 20MB
  }
});

// 4. Cấu hình upload file Excel import từ vựng (WBS 5.4)
const excelStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, directories.temp);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `excel-import-${uniqueSuffix}${ext}`);
  }
});

const excelFileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowed = ['.xlsx', '.xls', '.csv'];
  if (
    allowed.includes(ext) ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    file.mimetype === 'application/vnd.ms-excel' ||
    file.mimetype === 'text/csv'
  ) {
    return cb(null, true);
  }

  const err = new Error('Chỉ chấp nhận file Excel định dạng .xlsx, .xls hoặc .csv');
  err.statusCode = 400;
  return cb(err, false);
};

const uploadExcelFile = multer({
  storage: excelStorage,
  fileFilter: excelFileFilter,
  limits: {
    fileSize: 15 * 1024 * 1024 // 15MB
  }
});

// 5. Cấu hình upload file âm thanh bài nói Speaking (WBS 8.4.4)
const speakingStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, directories.speakingSubmissions);
  },
  filename: (req, file, cb) => {
    let ext = path.extname(file.originalname).toLowerCase();
    if (!ext) {
      if (file.mimetype.includes('webm')) ext = '.webm';
      else if (file.mimetype.includes('wav')) ext = '.wav';
      else if (file.mimetype.includes('ogg')) ext = '.ogg';
      else ext = '.mp3';
    }
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `speaking-${uniqueSuffix}${ext}`);
  }
});

const speakingFileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExts = ['.webm', '.mp3', '.wav', '.ogg', '.m4a'];
  const isAudioMime =
    file.mimetype.startsWith('audio/') ||
    file.mimetype.startsWith('video/webm') ||
    file.mimetype === 'application/octet-stream';

  if (allowedExts.includes(ext) || isAudioMime) {
    return cb(null, true);
  }

  const err = new Error('File âm thanh bài nói Speaking không hợp lệ. Cho phép định dạng: .webm, .mp3, .wav, .ogg!');
  err.statusCode = 400;
  return cb(err, false);
};

const uploadSpeakingSubmission = multer({
  storage: speakingStorage,
  fileFilter: speakingFileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB
  }
});

// 6. Cấu hình upload hình ảnh đính kèm thảo luận bài học (WBS 10.4.3)
const discussionStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, directories.discussions);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `discussion-${uniqueSuffix}${ext}`);
  }
});

const discussionFileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|webp/;
  const mimeMatch = allowedTypes.test(file.mimetype);
  const extMatch = allowedTypes.test(path.extname(file.originalname).toLowerCase());

  if (mimeMatch && extMatch) {
    return cb(null, true);
  }

  const error = new Error('Chỉ cho phép tải lên file ảnh đính kèm định dạng: JPG, PNG, WEBP!');
  error.statusCode = 400;
  return cb(error, false);
};

const uploadDiscussionAttachment = multer({
  storage: discussionStorage,
  fileFilter: discussionFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // Giới hạn 5MB (WBS 10.4.3)
  }
});

// 7. Cấu hình upload ảnh đại diện Avatar người dùng (WBS 2.5)
const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, directories.avatars);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const userId = req.user?.userId || req.user?.id || 'user';
    const timestamp = Date.now();
    cb(null, `avatar-${userId}-${timestamp}${ext}`);
  }
});

const avatarFilter = (req, file, cb) => {
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

  const mimeMatch = allowedMimeTypes.includes(file.mimetype) || file.mimetype.startsWith('image/');
  const extMatch = allowedExts.includes(ext);

  if (mimeMatch && extMatch) {
    return cb(null, true);
  }

  const error = new Error('Chỉ cho phép tải lên file ảnh định dạng: JPG, JPEG, PNG, WEBP!');
  error.statusCode = 400;
  return cb(error, false);
};

const uploadAvatar = multer({
  storage: avatarStorage,
  fileFilter: avatarFilter,
  limits: {
    fileSize: 3 * 1024 * 1024 // Giới hạn 3MB theo yêu cầu
  }
});

// 8. Upload HTML trang study4 để nhập đề (giữ trong RAM, không ghi đĩa)
const STUDY4_HTML_MAX_BYTES = 15 * 1024 * 1024; // 15MB mỗi file
const study4HtmlUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: STUDY4_HTML_MAX_BYTES, files: 2 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.html', '.htm'].includes(ext) || file.mimetype === 'text/html') {
      return cb(null, true);
    }
    const err = new Error(`File "${file.fieldname}" phải là trang HTML (.html) lưu từ trình duyệt`);
    err.statusCode = 400;
    return cb(err, false);
  }
}).fields([
  { name: 'details', maxCount: 1 },
  { name: 'result', maxCount: 1 }
]);

// Bọc lỗi Multer (quá dung lượng, sai tên field...) thành lỗi 4xx có thông báo tiếng Việt
const uploadStudy4Html = (req, res, next) => {
  study4HtmlUpload(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const wrapped = new Error(
        err.code === 'LIMIT_FILE_SIZE'
          ? `Mỗi file HTML tối đa ${STUDY4_HTML_MAX_BYTES / 1024 / 1024}MB`
          : `Upload không hợp lệ (${err.code}): chỉ nhận field "details" và "result"`
      );
      wrapped.statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return next(wrapped);
    }
    return next(err);
  });
};

// File người dùng tải lên đi qua withPersist: có Cloudinary thì đẩy lên mây (Render xóa đĩa mỗi lần deploy).
// File Excel import chỉ đọc rồi xóa ngay nên giữ trên đĩa.
module.exports = {
  directories,
  uploadStudy4Html,
  uploadThumbnail: withPersist(uploadThumbnail),
  uploadLessonFiles: withPersist(uploadLessonFiles),
  uploadVocabFiles: withPersist(uploadVocabFiles),
  uploadExcelFile,
  uploadSpeakingSubmission: withPersist(uploadSpeakingSubmission),
  uploadDiscussionAttachment: withPersist(uploadDiscussionAttachment),
  uploadAvatar: withPersist(uploadAvatar)
};
