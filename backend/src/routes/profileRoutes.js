const express = require('express');
const router = express.Router();

const profileController = require('../controllers/profileController');
const { verifyToken } = require('../middlewares/authMiddleware');
const { uploadAvatar } = require('../middlewares/uploadMiddleware');

// Tất cả các route profile đều được bảo vệ bằng middleware xác thực JWT
router.use(verifyToken);

/**
 * @route   GET /api/profile
 * @desc    Lấy đầy đủ thông tin hồ sơ của user hiện tại
 * @access  Private (Authenticated users)
 */
router.get('/', profileController.getProfile);

/**
 * @route   PUT /api/profile
 * @desc    Cập nhật thông tin cá nhân (full_name, phone) và mục tiêu học tập (daily_goal_minutes, current_level)
 * @access  Private
 */
router.put('/', profileController.updateProfile);

/**
 * @route   POST /api/profile/avatar
 * @desc    Tải lên ảnh đại diện cá nhân mới
 * @access  Private
 */
router.post('/avatar', uploadAvatar.single('avatar'), profileController.uploadAvatar);

/**
 * @route   PUT /api/profile/change-password
 * @desc    Thay đổi mật khẩu tài khoản
 * @access  Private
 */
router.put('/change-password', profileController.changePassword);

module.exports = router;
