const { pool } = require('../config/db');

/**
 * Giáo viên phụ trách khóa học (bảng course_teachers).
 *  - role 'owner'   : giáo viên tự tạo khóa học
 *  - role 'assigned': Admin phân công
 */
const courseTeacherModel = {
  async isTeacherOfCourse(teacherId, courseId) {
    const [rows] = await pool.query(
      'SELECT 1 FROM course_teachers WHERE teacher_id = ? AND course_id = ? LIMIT 1',
      [Number(teacherId), Number(courseId)]
    );
    return rows.length > 0;
  },

  /** Trong danh sách courseIds, trả về những khóa giáo viên này phụ trách */
  async filterTeacherCourses(teacherId, courseIds) {
    if (!courseIds.length) return [];
    const [rows] = await pool.query(
      'SELECT course_id FROM course_teachers WHERE teacher_id = ? AND course_id IN (?)',
      [Number(teacherId), courseIds.map(Number)]
    );
    return rows.map((r) => r.course_id);
  },

  async listCourseIdsOfTeacher(teacherId) {
    const [rows] = await pool.query('SELECT course_id FROM course_teachers WHERE teacher_id = ?', [
      Number(teacherId)
    ]);
    return rows.map((r) => r.course_id);
  },

  /** { [courseId]: [{ id, username, full_name, email, assignment }] } */
  async listTeachersByCourseIds(courseIds) {
    const map = {};
    if (!courseIds.length) return map;
    const [rows] = await pool.query(
      `SELECT ct.course_id, ct.role AS assignment, u.id, u.username, u.full_name, u.email
         FROM course_teachers ct
         JOIN users u ON u.id = ct.teacher_id
        WHERE ct.course_id IN (?)
        ORDER BY ct.role = 'owner' DESC, ct.assigned_at ASC`,
      [courseIds.map(Number)]
    );
    rows.forEach(({ course_id, ...t }) => {
      (map[course_id] = map[course_id] || []).push(t);
    });
    return map;
  },

  /** Khóa học giáo viên đang phụ trách (dùng cho trang Tài khoản) */
  async listCoursesOfTeacher(teacherId) {
    const [rows] = await pool.query(
      `SELECT c.id, c.title, c.level, c.is_published, ct.role AS assignment, ct.assigned_at,
              (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS total_lessons,
              (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS total_learners
         FROM course_teachers ct
         JOIN courses c ON c.id = ct.course_id
        WHERE ct.teacher_id = ?
        ORDER BY ct.assigned_at DESC`,
      [Number(teacherId)]
    );
    return rows;
  },

  /** true = thêm mới, false = giáo viên đã phụ trách khóa này từ trước */
  async addTeacher(courseId, teacherId, role = 'assigned', assignedBy = null) {
    try {
      await pool.query(
        'INSERT INTO course_teachers (course_id, teacher_id, role, assigned_by) VALUES (?, ?, ?, ?)',
        [Number(courseId), Number(teacherId), role, assignedBy]
      );
      return true;
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') return false;
      throw err;
    }
  },

  async removeTeacher(courseId, teacherId) {
    const [result] = await pool.query(
      'DELETE FROM course_teachers WHERE course_id = ? AND teacher_id = ?',
      [Number(courseId), Number(teacherId)]
    );
    return result.affectedRows > 0;
  }
};

module.exports = courseTeacherModel;
