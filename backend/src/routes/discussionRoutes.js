const express = require('express');
const router = express.Router();

const discussionController = require('../controllers/discussionController');
const { verifyToken, optionalAuth } = require('../middlewares/authMiddleware');
const { uploadDiscussionAttachment } = require('../middlewares/uploadMiddleware');

/**
 * Middleware bọc upload linh hoạt cho phép trường file có tên là 'attachment' hoặc 'image'
 */
const [receiveDiscussionFiles, persistDiscussionFiles] = uploadDiscussionAttachment.fields([
  { name: 'attachment', maxCount: 1 },
  { name: 'image', maxCount: 1 }
]);
const handleDiscussionUpload = (req, res, next) => {
  receiveDiscussionFiles(req, res, (err) => {
    if (err) return next(err);
    // Đẩy lên Cloudinary (nếu có cấu hình) trước khi controller đọc URL
    persistDiscussionFiles(req, res, (persistErr) => {
      if (persistErr) return next(persistErr);
      if (req.files) {
        if (req.files.attachment && req.files.attachment[0]) {
          req.file = req.files.attachment[0];
        } else if (req.files.image && req.files.image[0]) {
          req.file = req.files.image[0];
        }
      }
      next();
    });
  });
};

// 1. GET /api/lessons/:lessonId/discussions - Danh sách thảo luận bài giảng phân cấp (WBS 10.2)
router.get('/lessons/:lessonId/discussions', optionalAuth, discussionController.getLessonDiscussions);
// Hỗ trợ alias GET /api/discussions/lessons/:lessonId
router.get('/discussions/lessons/:lessonId', optionalAuth, discussionController.getLessonDiscussions);

// 2. POST /api/lessons/:lessonId/discussions - Gửi bình luận thảo luận kèm ảnh (WBS 10.3, 10.4)
router.post(
  '/lessons/:lessonId/discussions',
  verifyToken,
  handleDiscussionUpload,
  discussionController.createDiscussion
);
// Hỗ trợ alias POST /api/discussions/lessons/:lessonId
router.post(
  '/discussions/lessons/:lessonId',
  verifyToken,
  handleDiscussionUpload,
  discussionController.createDiscussion
);

// 3. POST /api/discussions/:commentId/reply - Trả lời bình luận thảo luận (WBS 10.5)
router.post(
  '/discussions/:commentId/reply',
  verifyToken,
  handleDiscussionUpload,
  discussionController.replyDiscussion
);

// 4. PUT /api/discussions/:id - Sửa bình luận thảo luận (WBS 10.6)
router.put(
  '/discussions/:id',
  verifyToken,
  handleDiscussionUpload,
  discussionController.updateDiscussion
);

// 5. DELETE /api/discussions/:id - Xóa bình luận thảo luận (WBS 10.7)
router.delete(
  '/discussions/:id',
  verifyToken,
  discussionController.deleteDiscussion
);

module.exports = router;
