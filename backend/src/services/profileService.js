const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const profileModel = require('../models/profileModel');

const VALID_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'TOEIC', 'IELTS'];

/**
 * Lấy toàn bộ thông tin hồ sơ của người dùng hiện tại (WBS 2.5, 7.8, 9.11)
 * @param {number} userId
 */
const getProfile = async (userId) => {
  const user = await profileModel.getUserBasicInfo(userId);
  if (!user) {
    const error = new Error('Không tìm thấy thông tin người dùng');
    error.statusCode = 404;
    throw error;
  }

  const [learnerProfile, enrolledCourses, examAttempts, certificates] = await Promise.all([
    profileModel.getLearnerProfile(userId),
    profileModel.getEnrolledCourses(userId),
    profileModel.getExamAttempts(userId),
    profileModel.getCertificates(userId)
  ]);

  return {
    user,
    learnerProfile,
    enrolledCourses,
    examAttempts,
    certificates
  };
};

/**
 * Cập nhật thông tin cá nhân và mục tiêu học tập (WBS 2.7, 2.8, 2.11)
 * @param {number} userId
 * @param {Object} updateData
 */
const updateProfile = async (userId, { full_name, phone, daily_goal_minutes, current_level }) => {
  // 1. Kiểm tra người dùng có tồn tại không
  const existingUser = await profileModel.getUserBasicInfo(userId);
  if (!existingUser) {
    const error = new Error('Không tìm thấy tài khoản người dùng');
    error.statusCode = 404;
    throw error;
  }

  // 2. Validate số điện thoại (nếu có cung cấp)
  const trimmedPhone = phone !== undefined && phone !== null ? String(phone).trim() : null;
  if (trimmedPhone) {
    // Định dạng số điện thoại Việt Nam hoặc quốc tế chuẩn (9-15 số)
    const phoneRegex = /^(0|\+84)[3|5|7|8|9][0-9]{8}$|^[0-9+\s\-()]{8,15}$/;
    if (!phoneRegex.test(trimmedPhone)) {
      const error = new Error('Số điện thoại không đúng định dạng');
      error.statusCode = 400;
      throw error;
    }
  }

  // 3. Validate mục tiêu học tập (daily_goal_minutes: 5 - 300 phút)
  let goalMinutes = 30;
  if (daily_goal_minutes !== undefined && daily_goal_minutes !== null) {
    const parsedGoal = Number(daily_goal_minutes);
    if (isNaN(parsedGoal) || parsedGoal < 5 || parsedGoal > 300) {
      const error = new Error('Mục tiêu học mỗi ngày phải nằm trong khoảng từ 5 đến 300 phút');
      error.statusCode = 400;
      throw error;
    }
    goalMinutes = Math.round(parsedGoal);
  } else {
    const currentLearner = await profileModel.getLearnerProfile(userId);
    goalMinutes = currentLearner?.daily_goal_minutes || 30;
  }

  // 4. Validate trình độ học tập hiện tại
  let level = 'A1';
  if (current_level) {
    if (!VALID_LEVELS.includes(current_level)) {
      const error = new Error(`Trình độ không hợp lệ. Cho phép: ${VALID_LEVELS.join(', ')}`);
      error.statusCode = 400;
      throw error;
    }
    level = current_level;
  } else {
    const currentLearner = await profileModel.getLearnerProfile(userId);
    level = currentLearner?.current_level || 'A1';
  }

  const trimmedFullName = full_name !== undefined && full_name !== null ? String(full_name).trim() : existingUser.full_name;

  // 5. Cập nhật vào CSDL qua Model
  await profileModel.updateProfile(userId, {
    full_name: trimmedFullName || null,
    phone: trimmedPhone || null,
    daily_goal_minutes: goalMinutes,
    current_level: level
  });

  // Trả về dữ liệu mới nhất
  return getProfile(userId);
};

/**
 * Tải lên ảnh đại diện mới, xóa ảnh cũ nếu có và cập nhật CSDL (WBS 2.5)
 * @param {number} userId
 * @param {Object} file - File object từ multer
 */
const uploadAvatar = async (userId, file) => {
  if (!file) {
    const error = new Error('Vui lòng chọn file ảnh hợp lệ để tải lên');
    error.statusCode = 400;
    throw error;
  }

  const userAuth = await profileModel.getUserAuthAndAvatar(userId);
  if (!userAuth) {
    const error = new Error('Người dùng không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  // Đường dẫn ảnh tương đối phục vụ qua express.static
  const newAvatarUrl = `/uploads/avatars/${file.filename}`;

  // Xóa ảnh đại diện cũ trên ổ đĩa nếu là file cục bộ và không phải ảnh mặc định
  const oldAvatar = userAuth.avatar_url;
  if (oldAvatar && oldAvatar.startsWith('/uploads/avatars/')) {
    const relativeSubPath = oldAvatar.replace(/^\//, ''); // Bỏ dấu gạch chéo đầu
    const oldFilePath = path.join(__dirname, '../../', relativeSubPath);
    try {
      if (fs.existsSync(oldFilePath)) {
        fs.unlinkSync(oldFilePath);
      }
    } catch (fsErr) {
      console.warn('⚠️ [Avatar] Không thể xóa file ảnh cũ:', fsErr.message);
    }
  }

  // Cập nhật CSDL
  await profileModel.updateAvatar(userId, newAvatarUrl);

  return {
    avatar_url: newAvatarUrl
  };
};

/**
 * Thay đổi mật khẩu người dùng (WBS 2.8)
 * @param {number} userId
 * @param {Object} passwordData
 * @param {string} passwordData.currentPassword
 * @param {string} passwordData.newPassword
 */
const changePassword = async (userId, { currentPassword, newPassword }) => {
  if (!currentPassword || typeof currentPassword !== 'string') {
    const error = new Error('Vui lòng nhập mật khẩu hiện tại');
    error.statusCode = 400;
    throw error;
  }

  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
    const error = new Error('Mật khẩu mới phải có tối thiểu 6 ký tự');
    error.statusCode = 400;
    throw error;
  }

  const userAuth = await profileModel.getUserAuthAndAvatar(userId);
  if (!userAuth) {
    const error = new Error('Người dùng không tồn tại');
    error.statusCode = 404;
    throw error;
  }

  // So khớp mật khẩu hiện tại bằng bcryptjs
  const isMatch = await bcrypt.compare(currentPassword, userAuth.password_hash);
  if (!isMatch) {
    const error = new Error('Mật khẩu hiện tại không chính xác');
    error.statusCode = 400;
    throw error;
  }

  // Không cho phép mật khẩu mới giống hệt mật khẩu cũ
  const isSamePassword = await bcrypt.compare(newPassword, userAuth.password_hash);
  if (isSamePassword) {
    const error = new Error('Mật khẩu mới không được trùng với mật khẩu hiện tại');
    error.statusCode = 400;
    throw error;
  }

  // Mã hóa mật khẩu mới (salt rounds = 10)
  const saltRounds = 10;
  const newPasswordHash = await bcrypt.hash(newPassword, saltRounds);

  // Cập nhật CSDL
  await profileModel.updatePassword(userId, newPasswordHash);

  return {
    success: true,
    message: 'Đổi mật khẩu thành công!'
  };
};

module.exports = {
  getProfile,
  updateProfile,
  uploadAvatar,
  changePassword
};
