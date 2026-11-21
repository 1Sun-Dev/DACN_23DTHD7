const { pool } = require('../config/db');

/**
 * Lấy thông tin cơ bản của người dùng (tuyệt đối không lấy password_hash)
 * @param {number} userId
 * @param {Object} [connection]
 */
const getUserBasicInfo = async (userId, connection = pool) => {
  const query = `
    SELECT id, username, full_name, email, phone, avatar_url, role, created_at
    FROM users
    WHERE id = ?
    LIMIT 1
  `;
  const [rows] = await connection.query(query, [userId]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Lấy thông tin học tập của học viên từ learner_profiles
 * @param {number} userId
 * @param {Object} [connection]
 */
const getLearnerProfile = async (userId, connection = pool) => {
  const query = `
    SELECT 
      COALESCE(daily_goal_minutes, daily_study_goal_minutes, 30) AS daily_goal_minutes,
      COALESCE(current_streak, 0) AS current_streak,
      COALESCE(current_level, target_level, 'A1') AS current_level
    FROM learner_profiles
    WHERE user_id = ?
    LIMIT 1
  `;
  const [rows] = await connection.query(query, [userId]);
  if (rows.length > 0) {
    return rows[0];
  }
  // Giá trị mặc định nếu chưa có bản ghi
  return {
    daily_goal_minutes: 30,
    current_streak: 0,
    current_level: 'A1'
  };
};

/**
 * Lấy danh sách khóa học người dùng đang theo học kèm tiến độ hoàn thành
 * @param {number} userId
 * @param {Object} [connection]
 */
const getEnrolledCourses = async (userId, connection = pool) => {
  const query = `
    SELECT 
      e.id AS enrollment_id,
      e.course_id,
      e.progress_percentage,
      e.enrolled_at,
      c.title,
      c.description,
      c.level,
      c.thumbnail_url
    FROM enrollments e
    JOIN courses c ON e.course_id = c.id
    WHERE e.user_id = ?
    ORDER BY e.enrolled_at DESC
  `;
  const [rows] = await connection.query(query, [userId]);
  return rows;
};

/**
 * Lấy lịch sử làm bài thi thử của người dùng (sắp xếp mới nhất trước)
 * @param {number} userId
 * @param {Object} [connection]
 */
const getExamAttempts = async (userId, connection = pool) => {
  const query = `
    SELECT 
      ea.id,
      ea.exam_id,
      e.title AS exam_title,
      e.exam_type,
      e.duration_minutes,
      ea.started_at,
      ea.submitted_at,
      ea.score,
      ea.correct_count,
      ea.total_questions,
      ea.recommended_level,
      ea.status
    FROM exam_attempts ea
    JOIN exams e ON ea.exam_id = e.id
    WHERE ea.user_id = ?
    ORDER BY ea.started_at DESC
  `;
  const [rows] = await connection.query(query, [userId]);
  return rows;
};

/**
 * Lấy danh sách chứng nhận khóa học đã đạt được
 * @param {number} userId
 * @param {Object} [connection]
 */
const getCertificates = async (userId, connection = pool) => {
  const query = `
    SELECT 
      cert.id,
      cert.certificate_code,
      cert.average_score,
      cert.issued_at,
      cert.course_id,
      c.title AS course_title,
      c.thumbnail_url,
      c.level AS course_level
    FROM certificates cert
    JOIN courses c ON cert.course_id = c.id
    WHERE cert.user_id = ?
    ORDER BY cert.issued_at DESC
  `;
  const [rows] = await connection.query(query, [userId]);
  return rows;
};

/**
 * Cập nhật thông tin cá nhân và mục tiêu học tập (Bắt buộc dùng Transaction vì liên quan 2 bảng)
 * @param {number} userId
 * @param {Object} profileData
 * @param {string} profileData.full_name
 * @param {string} profileData.phone
 * @param {number} profileData.daily_goal_minutes
 * @param {string} profileData.current_level
 */
const updateProfile = async (userId, { full_name, phone, daily_goal_minutes, current_level }) => {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 1. Cập nhật bảng users
    await connection.query(
      `UPDATE users 
       SET full_name = ?, phone = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`,
      [full_name, phone, userId]
    );

    // 2. Cập nhật hoặc thêm mới vào learner_profiles
    const [existing] = await connection.query(
      `SELECT id FROM learner_profiles WHERE user_id = ? LIMIT 1`,
      [userId]
    );

    if (existing.length > 0) {
      await connection.query(
        `UPDATE learner_profiles 
         SET daily_goal_minutes = ?, current_level = ?, updated_at = CURRENT_TIMESTAMP 
         WHERE user_id = ?`,
        [daily_goal_minutes, current_level, userId]
      );
    } else {
      await connection.query(
        `INSERT INTO learner_profiles (user_id, daily_goal_minutes, current_level, current_streak)
         VALUES (?, ?, ?, 0)`,
        [userId, daily_goal_minutes, current_level]
      );
    }

    await connection.commit();

    return {
      userId,
      full_name,
      phone,
      daily_goal_minutes,
      current_level
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Cập nhật đường dẫn avatar_url mới cho người dùng
 * @param {number} userId
 * @param {string} avatarUrl
 */
const updateAvatar = async (userId, avatarUrl) => {
  const query = `
    UPDATE users 
    SET avatar_url = ?, updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `;
  await pool.query(query, [avatarUrl, userId]);
  return { avatar_url: avatarUrl };
};

/**
 * Lấy mật khẩu băm và avatar hiện tại để kiểm tra xác thực hoặc xóa file cũ
 * @param {number} userId
 */
const getUserAuthAndAvatar = async (userId) => {
  const query = `
    SELECT id, password_hash, avatar_url 
    FROM users 
    WHERE id = ? 
    LIMIT 1
  `;
  const [rows] = await pool.query(query, [userId]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Cập nhật mật khẩu băm mới cho người dùng
 * @param {number} userId
 * @param {string} passwordHash
 */
const updatePassword = async (userId, passwordHash) => {
  const query = `
    UPDATE users 
    SET password_hash = ?, updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `;
  await pool.query(query, [passwordHash, userId]);
  return true;
};

module.exports = {
  getUserBasicInfo,
  getLearnerProfile,
  getEnrolledCourses,
  getExamAttempts,
  getCertificates,
  updateProfile,
  updateAvatar,
  getUserAuthAndAvatar,
  updatePassword
};
