const { pool } = require('../config/db');

/**
 * Model quản lý truy vấn CSDL cho Phân hệ 8.0: Bài nộp Writing & Speaking
 */
const submissionModel = {
  /**
   * Lấy danh sách bài nộp có bộ lọc, tìm kiếm và phân trang
   * Học viên chỉ xem bài của mình; Giáo viên/Admin xem được toàn bộ
   */
  async findSubmissions({
    userId = null,
    role = 'Learner',
    exerciseId = null,
    submissionType = null,
    status = null,
    keyword = null,
    page = 1,
    limit = 10
  }) {
    const offset = (Number(page) - 1) * Number(limit);
    const conditions = [];
    const params = [];

    // Phân quyền: Học viên chỉ thấy bài nộp của chính mình
    if (!['Admin', 'Teacher'].includes(role)) {
      conditions.push('s.user_id = ?');
      params.push(userId);
    } else if (userId && !isNaN(Number(userId))) {
      // Admin/Teacher có thể lọc theo 1 học viên cụ thể nếu truyền query userId
      conditions.push('s.user_id = ?');
      params.push(userId);
    }

    if (exerciseId) {
      conditions.push('s.exercise_id = ?');
      params.push(exerciseId);
    }

    if (submissionType) {
      conditions.push('s.submission_type = ?');
      params.push(submissionType);
    }

    if (status) {
      conditions.push('s.status = ?');
      params.push(status);
    }

    if (keyword && keyword.trim()) {
      conditions.push('(u.username LIKE ? OR e.title LIKE ? OR s.writing_content LIKE ?)');
      const like = `%${keyword.trim()}%`;
      params.push(like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // 1. Đếm tổng số bản ghi
    const countSql = `
      SELECT COUNT(*) AS total
      FROM submissions s
      JOIN users u ON s.user_id = u.id
      JOIN exercises e ON s.exercise_id = e.id
      ${whereClause}
    `;
    const [countRows] = await pool.query(countSql, params);
    const total = countRows[0]?.total || 0;

    // 2. Lấy dữ liệu phân trang (kết hợp bảng submission_grades để lấy điểm và nhận xét)
    const dataSql = `
      SELECT 
        s.id,
        s.user_id,
        s.exercise_id,
        s.submission_type,
        s.writing_content,
        s.word_count,
        s.speaking_audio_url,
        s.audio_duration_seconds,
        s.status,
        sg.total_score AS score,
        sg.teacher_feedback AS feedback,
        s.submitted_at,
        s.updated_at,
        u.username AS learner_name,
        u.email AS learner_email,
        e.title AS exercise_title,
        e.skill_type,
        c.title AS course_title
      FROM submissions s
      JOIN users u ON s.user_id = u.id
      JOIN exercises e ON s.exercise_id = e.id
      LEFT JOIN courses c ON e.course_id = c.id
      LEFT JOIN submission_grades sg ON s.id = sg.submission_id
      ${whereClause}
      ORDER BY s.submitted_at DESC
      LIMIT ? OFFSET ?
    `;

    const [rows] = await pool.query(dataSql, [...params, Number(limit), Number(offset)]);

    return {
      items: rows,
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)) || 1
    };
  },

  /**
   * Lấy chi tiết 1 bài nộp theo ID (kèm điểm từ bảng submission_grades)
   */
  async findSubmissionById(id) {
    const sql = `
      SELECT 
        s.id,
        s.user_id,
        s.exercise_id,
        s.submission_type,
        s.writing_content,
        s.word_count,
        s.speaking_audio_url,
        s.audio_duration_seconds,
        s.status,
        sg.total_score AS score,
        sg.teacher_feedback AS feedback,
        s.submitted_at,
        s.updated_at,
        u.username AS learner_name,
        u.email AS learner_email,
        e.title AS exercise_title,
        e.description AS exercise_description,
        e.skill_type,
        c.title AS course_title
      FROM submissions s
      JOIN users u ON s.user_id = u.id
      JOIN exercises e ON s.exercise_id = e.id
      LEFT JOIN courses c ON e.course_id = c.id
      LEFT JOIN submission_grades sg ON s.id = sg.submission_id
      WHERE s.id = ?
    `;
    const [rows] = await pool.query(sql, [id]);
    return rows[0] || null;
  },

  /**
   * Thêm 1 bài nộp mới (Writing hoặc Speaking)
   */
  async createSubmission({
    userId,
    exerciseId,
    submissionType,
    writingContent = null,
    wordCount = 0,
    speakingAudioUrl = null,
    audioDurationSeconds = 0
  }) {
    const sql = `
      INSERT INTO submissions (
        user_id,
        exercise_id,
        submission_type,
        writing_content,
        word_count,
        speaking_audio_url,
        audio_duration_seconds,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted')
    `;
    const [result] = await pool.query(sql, [
      userId,
      exerciseId,
      submissionType,
      writingContent,
      wordCount,
      speakingAudioUrl,
      audioDurationSeconds
    ]);
    return result.insertId;
  },

  /**
   * Chỉnh sửa thông tin bài nộp (khi chưa được chấm điểm)
   */
  async updateSubmission(id, updateData) {
    const fields = [];
    const values = [];

    if (updateData.writingContent !== undefined) {
      fields.push('writing_content = ?');
      values.push(updateData.writingContent);
    }
    if (updateData.wordCount !== undefined) {
      fields.push('word_count = ?');
      values.push(updateData.wordCount);
    }
    if (updateData.speakingAudioUrl !== undefined) {
      fields.push('speaking_audio_url = ?');
      values.push(updateData.speakingAudioUrl);
    }
    if (updateData.audioDurationSeconds !== undefined) {
      fields.push('audio_duration_seconds = ?');
      values.push(updateData.audioDurationSeconds);
    }
    if (updateData.status !== undefined) {
      fields.push('status = ?');
      values.push(updateData.status);
    }

    if (fields.length === 0) return false;

    fields.push('updated_at = CURRENT_TIMESTAMP');
    const sql = `UPDATE submissions SET ${fields.join(', ')} WHERE id = ?`;
    values.push(id);

    const [result] = await pool.query(sql, values);
    return result.affectedRows > 0;
  },

  /**
   * Xóa một bài nộp
   */
  async deleteSubmission(id) {
    const sql = 'DELETE FROM submissions WHERE id = ?';
    const [result] = await pool.query(sql, [id]);
    return result.affectedRows > 0;
  },

  /**
   * Tìm bài tập theo ID
   */
  async findExerciseById(id) {
    const sql = `
      SELECT 
        e.*,
        c.title AS course_title,
        l.title AS lesson_title
      FROM exercises e
      LEFT JOIN courses c ON e.course_id = c.id
      LEFT JOIN lessons l ON e.lesson_id = l.id
      WHERE e.id = ?
    `;
    const [rows] = await pool.query(sql, [id]);
    return rows[0] || null;
  },

  /**
   * Lấy danh sách bài tập thực hành (Writing / Speaking)
   */
  async findExercises({ skillType = null, limit = 50 }) {
    const conditions = [];
    const params = [];

    if (skillType) {
      conditions.push('e.skill_type = ?');
      params.push(skillType);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT 
        e.id,
        e.title,
        e.description,
        e.skill_type,
        e.allowed_file_types,
        c.title AS course_title
      FROM exercises e
      LEFT JOIN courses c ON e.course_id = c.id
      ${where}
      ORDER BY e.id ASC
      LIMIT ?
    `;
    const [rows] = await pool.query(sql, [...params, Number(limit)]);
    return rows;
  }
};

module.exports = submissionModel;
