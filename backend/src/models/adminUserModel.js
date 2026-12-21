const { pool } = require('../config/db');

const USER_COLUMNS = `u.id, u.username, u.full_name, u.email, u.phone, u.role, u.avatar_url, u.is_active,
  (u.google_id IS NOT NULL) AS has_google, u.created_at, u.updated_at`;

/**
 * Truy vấn dữ liệu tài khoản cho trang Quản trị người dùng.
 */
const adminUserModel = {
  /**
   * Danh sách có lọc + phân trang.
   * @param {{ search?: string, role?: string, status?: 'active'|'locked', page: number, limit: number }} q
   */
  async listUsers({ search, role, status, page, limit }) {
    const where = [];
    const params = [];
    if (search) {
      where.push('(u.username LIKE ? OR u.full_name LIKE ? OR u.email LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (role) {
      where.push('u.role = ?');
      params.push(role);
    }
    if (status) {
      where.push('u.is_active = ?');
      params.push(status === 'active' ? 1 : 0);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const offset = (page - 1) * limit;

    const [rows] = await pool.query(
      `SELECT ${USER_COLUMNS},
              (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) AS enrolled_count,
              (SELECT COUNT(*) FROM course_teachers ct WHERE ct.teacher_id = u.id) AS teaching_count
         FROM users u ${whereSql}
        ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM users u ${whereSql}`, params);
    return { rows, total: Number(total) };
  },

  /** Đếm theo vai trò và trạng thái (cho các thẻ thống kê) */
  async getStats() {
    const [rows] = await pool.query(
      'SELECT role, is_active, COUNT(*) AS n FROM users GROUP BY role, is_active'
    );
    const stats = { total: 0, active: 0, locked: 0, byRole: { Admin: 0, Teacher: 0, Learner: 0 } };
    for (const r of rows) {
      const n = Number(r.n);
      stats.total += n;
      if (r.is_active) stats.active += n;
      else stats.locked += n;
      stats.byRole[r.role] = (stats.byRole[r.role] || 0) + n;
    }
    return stats;
  },

  async findUser(id) {
    const [rows] = await pool.query(`SELECT ${USER_COLUMNS} FROM users u WHERE u.id = ? LIMIT 1`, [id]);
    return rows[0] || null;
  },

  /** Số liệu hoạt động của 1 tài khoản (khóa học ghi danh, bài nộp, lượt thi, bình luận) */
  async getActivity(id) {
    const count = async (sql) => {
      try {
        const [[row]] = await pool.query(sql, [id]);
        return Number(row.n);
      } catch {
        return null; // bảng chưa có ở DB cũ
      }
    };
    return {
      enrollments: await count('SELECT COUNT(*) AS n FROM enrollments WHERE user_id = ?'),
      submissions: await count('SELECT COUNT(*) AS n FROM submissions WHERE user_id = ?'),
      exam_attempts: await count('SELECT COUNT(*) AS n FROM exam_attempts WHERE user_id = ?'),
      discussions: await count('SELECT COUNT(*) AS n FROM lesson_discussions WHERE user_id = ?')
    };
  },

  /** Khóa học tài khoản đang theo học, kèm tiến độ */
  async listEnrollments(id) {
    const [rows] = await pool.query(
      `SELECT c.id, c.title, c.level, c.is_published, e.progress_percentage, e.enrolled_at
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
        WHERE e.user_id = ?
        ORDER BY e.enrolled_at DESC`,
      [id]
    );
    return rows.map((r) => ({ ...r, progress_percentage: Number(r.progress_percentage) }));
  },

  /** Số Admin đang hoạt động (để không khóa / hạ quyền Admin cuối cùng) */
  async countActiveAdmins() {
    const [[{ n }]] = await pool.query("SELECT COUNT(*) AS n FROM users WHERE role = 'Admin' AND is_active = 1");
    return Number(n);
  },

  /**
   * Đổi vai trò. Chuyển sang Learner thì tạo learner_profiles nếu chưa có (trang học viên cần bản ghi này).
   */
  async updateRole(id, role) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('UPDATE users SET role = ? WHERE id = ?', [role, id]);
      if (role === 'Learner') {
        await conn.query(
          `INSERT INTO learner_profiles (user_id, target_level, daily_study_goal_minutes, current_streak)
           SELECT ?, 'A1', 30, 0 FROM DUAL
           WHERE NOT EXISTS (SELECT 1 FROM learner_profiles WHERE user_id = ?)`,
          [id, id]
        );
      }
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  async updateActive(id, isActive) {
    await pool.query('UPDATE users SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, id]);
  }
};

module.exports = adminUserModel;
