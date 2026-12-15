const { pool } = require('../config/db');

/**
 * Tìm kiếm người dùng theo địa chỉ email
 * @param {string} email - Email cần tìm
 * @returns {Promise<Object|null>} Thông tin user hoặc null
 */
const findByEmail = async (email) => {
  const query = `
    SELECT id, username, email, google_id, password_hash, role, avatar_url, is_active, created_at, updated_at
    FROM users
    WHERE email = ?
    LIMIT 1
  `;
  const [rows] = await pool.execute(query, [email]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Tìm kiếm người dùng theo ID (không trả về password_hash)
 * @param {number} id - ID người dùng
 * @returns {Promise<Object|null>} Thông tin user hoặc null
 */
const findById = async (id) => {
  const query = `
    SELECT id, username, email, role, avatar_url, is_active, created_at, updated_at
    FROM users
    WHERE id = ?
    LIMIT 1
  `;
  const [rows] = await pool.execute(query, [id]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Tạo người dùng mới và khởi tạo hồ sơ học viên (nếu role là 'Learner')
 * Sử dụng Transaction để đảm bảo tính toàn vẹn dữ liệu giữa 2 bảng: users và learner_profiles
 * @param {Object} userData
 * @param {string} userData.username
 * @param {string} userData.email
 * @param {string} userData.passwordHash
 * @param {string} [userData.role='Learner']
 * @returns {Promise<Object>} Thông tin người dùng vừa được tạo
 */
const createUser = async ({ username, email, passwordHash, role = 'Learner', googleId = null, avatarUrl = null }) => {
  const connection = await pool.getConnection();

  try {
    // Bắt đầu Transaction
    await connection.beginTransaction();

    // 1. Thêm bản ghi vào bảng users
    const insertUserQuery = `
      INSERT INTO users (username, email, password_hash, role, google_id, avatar_url)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [userResult] = await connection.execute(insertUserQuery, [
      username,
      email,
      passwordHash,
      role,
      googleId,
      avatarUrl
    ]);
    const userId = userResult.insertId;

    // 2. Nếu role là 'Learner', tạo bản ghi tương ứng trong learner_profiles
    if (role === 'Learner') {
      const insertProfileQuery = `
        INSERT INTO learner_profiles (user_id, target_level, daily_study_goal_minutes, current_streak)
        VALUES (?, 'A1', 30, 0)
      `;
      await connection.execute(insertProfileQuery, [userId]);
    }

    // Commit Transaction thành công
    await connection.commit();

    return {
      id: userId,
      username,
      email,
      role
    };
  } catch (error) {
    // Rollback toàn bộ thao tác nếu xảy ra lỗi
    await connection.rollback();
    throw error;
  } finally {
    // Giải phóng connection trả lại cho pool
    connection.release();
  }
};

/**
 * Tìm user theo Google account id (sub)
 */
const findByGoogleId = async (googleId) => {
  const [rows] = await pool.execute(
    `SELECT id, username, email, google_id, password_hash, role, avatar_url, is_active, created_at, updated_at
     FROM users WHERE google_id = ? LIMIT 1`,
    [googleId]
  );
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Liên kết tài khoản Google vào user đã có (đăng ký bằng email trước đó); điền avatar nếu đang trống
 */
const linkGoogleId = async (userId, googleId, avatarUrl = null) => {
  await pool.execute(
    `UPDATE users SET google_id = ?, avatar_url = COALESCE(avatar_url, ?) WHERE id = ? AND google_id IS NULL`,
    [googleId, avatarUrl, userId]
  );
};

module.exports = {
  findByEmail,
  findById,
  findByGoogleId,
  linkGoogleId,
  createUser
};
