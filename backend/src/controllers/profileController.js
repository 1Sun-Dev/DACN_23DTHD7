const profileService = require('../services/profileService');

/**
 * Lấy đầy đủ thông tin hồ sơ người dùng hiện tại (WBS 2.5, 7.8, 9.11)
 * GET /api/profile
 */
const getProfile = async (req, res, next) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const profile = await profileService.getProfile(userId);

    return res.status(200).json({
      success: true,
      message: 'Lấy thông tin hồ sơ thành công',
      data: profile
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Cập nhật thông tin cá nhân và mục tiêu học tập (WBS 2.7, 2.11)
 * PUT /api/profile
 */
const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const { full_name, phone, daily_goal_minutes, current_level } = req.body;

    // Không cho phép sửa email và role qua endpoint profile
    const updated = await profileService.updateProfile(userId, {
      full_name,
      phone,
      daily_goal_minutes,
      current_level
    });

    return res.status(200).json({
      success: true,
      message: 'Cập nhật thông tin hồ sơ thành công',
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Tải lên ảnh đại diện mới (WBS 2.5)
 * POST /api/profile/avatar
 */
const uploadAvatar = async (req, res, next) => {
  try {
    const userId = req.user?.userId || req.user?.id;

    if (!req.file) {
      const error = new Error('Vui lòng chọn file ảnh để tải lên');
      error.statusCode = 400;
      return next(error);
    }

    const result = await profileService.uploadAvatar(userId, req.file);

    return res.status(200).json({
      success: true,
      message: 'Cập nhật ảnh đại diện thành công',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Thay đổi mật khẩu người dùng (WBS 2.8)
 * PUT /api/profile/change-password
 */
const changePassword = async (req, res, next) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const { currentPassword, newPassword } = req.body;

    const result = await profileService.changePassword(userId, {
      currentPassword,
      newPassword
    });

    return res.status(200).json({
      success: true,
      message: result.message || 'Đổi mật khẩu thành công!'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  uploadAvatar,
  changePassword
};
