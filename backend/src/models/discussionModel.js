const { pool } = require('../config/db');

/**
 * Model quản lý dữ liệu Thảo luận bài học (lesson_discussions)
 */
const discussionModel = {
  /**
   * Kiểm tra bài giảng có tồn tại hay không
   */
  async findLessonById(lessonId) {
    const [rows] = await pool.query('SELECT id, title, course_id FROM lessons WHERE id = ?', [lessonId]);
    return rows[0] || null;
  },

  /**
   * Lấy toàn bộ danh sách thảo luận của một bài giảng (kèm thông tin người dùng)
   */
  async getDiscussionsByLessonId(lessonId) {
    const query = `
      SELECT 
        d.id,
        d.lesson_id,
        d.user_id,
        d.parent_id,
        d.content,
        d.attachment_image_url,
        d.created_at,
        d.updated_at,
        u.username,
        u.email,
        u.role,
        u.avatar_url
      FROM lesson_discussions d
      JOIN users u ON d.user_id = u.id
      WHERE d.lesson_id = ?
      ORDER BY d.created_at ASC
    `;
    const [rows] = await pool.query(query, [lessonId]);
    return rows;
  },

  /**
   * Lấy chi tiết 1 bình luận theo ID
   */
  async findById(id) {
    const query = `
      SELECT 
        d.id,
        d.lesson_id,
        d.user_id,
        d.parent_id,
        d.content,
        d.attachment_image_url,
        d.created_at,
        d.updated_at,
        u.username,
        u.email,
        u.role,
        u.avatar_url
      FROM lesson_discussions d
      JOIN users u ON d.user_id = u.id
      WHERE d.id = ?
    `;
    const [rows] = await pool.query(query, [id]);
    return rows[0] || null;
  },

  /**
   * Tạo 1 bình luận thảo luận mới (gốc hoặc trả lời)
   */
  async create({ lesson_id, user_id, parent_id = null, content, attachment_image_url = null }) {
    const query = `
      INSERT INTO lesson_discussions (lesson_id, user_id, parent_id, content, attachment_image_url)
      VALUES (?, ?, ?, ?, ?)
    `;
    const [result] = await pool.query(query, [
      lesson_id,
      user_id,
      parent_id || null,
      content,
      attachment_image_url || null
    ]);
    return result.insertId;
  },

  /**
   * Cập nhật nội dung hoặc ảnh đính kèm của 1 bình luận
   */
  async update(id, { content, attachment_image_url }) {
    let query;
    let params;

    if (attachment_image_url !== undefined) {
      query = `
        UPDATE lesson_discussions
        SET content = ?, attachment_image_url = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `;
      params = [content, attachment_image_url, id];
    } else {
      query = `
        UPDATE lesson_discussions
        SET content = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `;
      params = [content, id];
    }

    const [result] = await pool.query(query, params);
    return result.affectedRows;
  },

  /**
   * Xóa 1 bình luận (và tự động xóa các câu trả lời con qua Foreign Key CASCADE)
   */
  async delete(id) {
    const [result] = await pool.query('DELETE FROM lesson_discussions WHERE id = ?', [id]);
    return result.affectedRows;
  }
};

module.exports = discussionModel;
