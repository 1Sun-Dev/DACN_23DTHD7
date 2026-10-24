const { pool } = require('../config/db');

/**
 * Model quản lý dữ liệu Thông báo và Đặt lịch nhắc học (notifications, user_notifications, study_reminders)
 */
const notificationModel = {
  /**
   * Lấy danh sách thông báo của 1 học viên / người dùng (WBS 11.2)
   */
  async getUserNotifications(userId, { page = 1, limit = 20, unreadOnly = false, keyword } = {}) {
    const offset = (Number(page) - 1) * Number(limit);
    let whereClause = 'WHERE un.user_id = ?';
    const params = [userId];

    if (unreadOnly) {
      whereClause += ' AND un.is_read = 0';
    }

    if (keyword && keyword.trim()) {
      whereClause += ' AND (n.title LIKE ? OR n.content LIKE ?)';
      const kw = `%${keyword.trim()}%`;
      params.push(kw, kw);
    }

    const countQuery = `
      SELECT COUNT(*) AS total
      FROM user_notifications un
      JOIN notifications n ON un.notification_id = n.id
      ${whereClause}
    `;
    const [countRows] = await pool.query(countQuery, params);
    const total = countRows[0]?.total || 0;

    const dataQuery = `
      SELECT 
        n.id,
        n.sender_id,
        n.course_id,
        n.title,
        n.content,
        n.created_at,
        n.updated_at,
        un.is_read,
        un.read_at,
        s.username AS sender_name,
        s.role AS sender_role,
        c.title AS course_title
      FROM user_notifications un
      JOIN notifications n ON un.notification_id = n.id
      LEFT JOIN users s ON n.sender_id = s.id
      LEFT JOIN courses c ON n.course_id = c.id
      ${whereClause}
      ORDER BY n.created_at DESC
      LIMIT ? OFFSET ?
    `;

    const dataParams = [...params, Number(limit), Number(offset)];
    const [rows] = await pool.query(dataQuery, dataParams);

    return {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)) || 1,
      items: rows
    };
  },

  /**
   * Đếm số lượng thông báo chưa đọc của người dùng
   */
  async countUserUnread(userId) {
    const query = 'SELECT COUNT(*) AS unreadCount FROM user_notifications WHERE user_id = ? AND is_read = 0';
    const [rows] = await pool.query(query, [userId]);
    return Number(rows[0]?.unreadCount || 0);
  },

  /**
   * Đánh dấu 1 thông báo là đã đọc (WBS 11.2)
   */
  async markAsRead(userId, notificationId) {
    const query = `
      UPDATE user_notifications
      SET is_read = 1, read_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND notification_id = ? AND is_read = 0
    `;
    const [result] = await pool.query(query, [userId, notificationId]);
    return result.affectedRows;
  },

  /**
   * Đánh dấu tất cả thông báo là đã đọc
   */
  async markAllAsRead(userId) {
    const query = `
      UPDATE user_notifications
      SET is_read = 1, read_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND is_read = 0
    `;
    const [result] = await pool.query(query, [userId]);
    return result.affectedRows;
  },

  /**
   * Lấy danh sách toàn bộ thông báo đã phát ra (Dành cho Quản trị viên & Giảng viên)
   */
  async getAllNotifications({ page = 1, limit = 15, keyword, courseId, senderId } = {}) {
    const offset = (Number(page) - 1) * Number(limit);
    let whereConditions = [];
    const params = [];

    if (keyword && keyword.trim()) {
      whereConditions.push('(n.title LIKE ? OR n.content LIKE ?)');
      const kw = `%${keyword.trim()}%`;
      params.push(kw, kw);
    }

    if (courseId) {
      whereConditions.push('n.course_id = ?');
      params.push(courseId);
    }

    if (senderId) {
      whereConditions.push('n.sender_id = ?');
      params.push(senderId);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    const countQuery = `SELECT COUNT(*) AS total FROM notifications n ${whereClause}`;
    const [countRows] = await pool.query(countQuery, params);
    const total = countRows[0]?.total || 0;

    const query = `
      SELECT 
        n.id,
        n.sender_id,
        n.course_id,
        n.title,
        n.content,
        n.created_at,
        n.updated_at,
        s.username AS sender_name,
        s.role AS sender_role,
        c.title AS course_title,
        (SELECT COUNT(*) FROM user_notifications WHERE notification_id = n.id) AS recipient_count,
        (SELECT COUNT(*) FROM user_notifications WHERE notification_id = n.id AND is_read = 1) AS read_count
      FROM notifications n
      LEFT JOIN users s ON n.sender_id = s.id
      LEFT JOIN courses c ON n.course_id = c.id
      ${whereClause}
      ORDER BY n.created_at DESC
      LIMIT ? OFFSET ?
    `;

    const dataParams = [...params, Number(limit), Number(offset)];
    const [rows] = await pool.query(query, dataParams);

    return {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)) || 1,
      items: rows
    };
  },

  /**
   * Lấy chi tiết 1 bài thông báo theo ID
   */
  async findById(id) {
    const query = `
      SELECT 
        n.id,
        n.sender_id,
        n.course_id,
        n.title,
        n.content,
        n.created_at,
        n.updated_at,
        s.username AS sender_name,
        s.role AS sender_role,
        c.title AS course_title
      FROM notifications n
      LEFT JOIN users s ON n.sender_id = s.id
      LEFT JOIN courses c ON n.course_id = c.id
      WHERE n.id = ?
    `;
    const [rows] = await pool.query(query, [id]);
    return rows[0] || null;
  },

  /**
   * Lấy danh sách ID người nhận:
   * - Nếu có course_id: Lấy tất cả học viên đã đăng ký khóa học đó
   * - Nếu không có course_id: Lấy tất cả người dùng trong hệ thống
   */
  async getRecipientUserIds(courseId = null, connection = null) {
    const conn = connection || pool;
    if (courseId) {
      const [rows] = await conn.query('SELECT DISTINCT user_id FROM enrollments WHERE course_id = ?', [courseId]);
      return rows.map((r) => r.user_id);
    }
    const [rows] = await conn.query('SELECT id AS user_id FROM users');
    return rows.map((r) => r.user_id);
  },

  /**
   * Tạo 1 thông báo và phân phối tới nhiều người dùng trong Transaction (WBS 11.3.3)
   */
  async createNotificationWithRecipients(connection, { sender_id, course_id, title, content, recipientUserIds }) {
    const [notifResult] = await connection.query(
      `INSERT INTO notifications (sender_id, course_id, title, content)
       VALUES (?, ?, ?, ?)`,
      [sender_id || null, course_id || null, title, content]
    );

    const notificationId = notifResult.insertId;

    if (recipientUserIds && recipientUserIds.length > 0) {
      // Chunk bulk insert nếu số lượng người nhận lớn
      const values = recipientUserIds.map((uId) => [uId, notificationId, 0]);
      await connection.query(
        `INSERT INTO user_notifications (user_id, notification_id, is_read)
         VALUES ?`,
        [values]
      );
    }

    return notificationId;
  },

  /**
   * Chỉnh sửa 1 thông báo (WBS 11.4)
   */
  async updateNotification(id, { title, content, course_id }) {
    const query = `
      UPDATE notifications
      SET title = ?, content = ?, course_id = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `;
    const [result] = await pool.query(query, [title, content, course_id || null, id]);
    return result.affectedRows;
  },

  /**
   * Xóa 1 thông báo (WBS 11.5)
   */
  async deleteNotification(id) {
    const [result] = await pool.query('DELETE FROM notifications WHERE id = ?', [id]);
    return result.affectedRows;
  },

  /**
   * Xóa nhiều bài thông báo (WBS 11.6)
   */
  async bulkDeleteNotifications(ids) {
    if (!ids || ids.length === 0) return 0;
    const [result] = await pool.query('DELETE FROM notifications WHERE id IN (?)', [ids]);
    return result.affectedRows;
  },

  /**
   * Lấy cấu hình Đặt lịch nhắc học của học viên (WBS 11.7)
   */
  async getStudyReminder(userId) {
    const query = 'SELECT id, user_id, reminder_time, is_enabled, updated_at FROM study_reminders WHERE user_id = ?';
    const [rows] = await pool.query(query, [userId]);
    return rows[0] || null;
  },

  /**
   * Cài đặt / Cập nhật lịch nhắc học (WBS 11.7.3)
   */
  async upsertStudyReminder(userId, { reminder_time, is_enabled }) {
    const query = `
      INSERT INTO study_reminders (user_id, reminder_time, is_enabled)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE 
        reminder_time = VALUES(reminder_time),
        is_enabled = VALUES(is_enabled),
        updated_at = CURRENT_TIMESTAMP
    `;
    const [result] = await pool.query(query, [userId, reminder_time, is_enabled ? 1 : 0]);
    return result;
  },

  /**
   * Lấy thông tin người dùng kèm streak days để gửi email nhắc học
   */
  async getUserWithProfile(userId) {
    const query = `
      SELECT 
        u.id, 
        u.username, 
        u.email, 
        u.role,
        COALESCE(lp.current_streak, 0) AS streak_days
      FROM users u
      LEFT JOIN learner_profiles lp ON u.id = lp.user_id
      WHERE u.id = ?
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows[0] || null;
  }
};

module.exports = notificationModel;
