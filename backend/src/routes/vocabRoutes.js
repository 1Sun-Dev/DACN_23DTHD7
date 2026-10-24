const express = require('express');
const router = express.Router();
const vocabController = require('../controllers/vocabController');
const { verifyToken, optionalAuth, authorizeRoles } = require('../middlewares/authMiddleware');
const { uploadVocabFiles, uploadExcelFile } = require('../middlewares/uploadMiddleware');

// Cấu hình Multer upload ảnh và audio minh họa từ vựng
const vocabUploadFields = uploadVocabFiles.fields([
  { name: 'image', maxCount: 1 },
  { name: 'audio', maxCount: 1 }
]);

// 1. Lấy danh sách từ vựng (Tra cứu / Flashcard) - WBS 5.2, 5.10
router.get('/', optionalAuth, vocabController.getVocabularies);

// 2. Import từ vựng hàng loạt từ file Excel (.xlsx, .xls, .csv) - WBS 5.4
router.post(
  '/import-excel',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  uploadExcelFile.single('file'),
  vocabController.importExcel
);

// 3. Xóa nhiều từ vựng (Bulk Delete) - WBS 5.7
router.post(
  '/bulk-delete',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  vocabController.bulkDeleteVocab
);

// 4. Lấy chi tiết 1 từ vựng
router.get('/:id', optionalAuth, vocabController.getVocabDetails);

// 5. Thêm mới 1 từ vựng - WBS 5.3
router.post(
  '/',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  vocabUploadFields,
  vocabController.createVocab
);

// 6. Sửa 1 từ vựng - WBS 5.5
router.put(
  '/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  vocabUploadFields,
  vocabController.updateVocab
);

// 7. Xóa 1 từ vựng - WBS 5.6
router.delete(
  '/:id',
  verifyToken,
  authorizeRoles('Admin', 'Teacher'),
  vocabController.deleteVocab
);

// 8. Đánh dấu trạng thái từ vựng của học viên ('mastered' / 'need_review') - WBS 5.9
router.post(
  '/:id/mark-status',
  verifyToken,
  vocabController.markStatus
);

module.exports = router;
