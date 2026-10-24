const { pool } = require('../config/db');

/**
 * Model quản lý truy vấn CSDL cho Phân hệ 9.0: Quản lý điểm học tập & Chứng chỉ
 */
const gradeModel = {
  /**
   * Lấy điểm và nhận xét của 1 bài nộp theo submissionId (WBS 9.2)
   */
  async findBySubmissionId(submissionId) {
    const sql = `
      SELECT 
        sg.id,
        sg.submission_id,
        sg.grader_id,
        sg.grammar_score,
        sg.vocabulary_score,
        sg.fluency_coherence_score,
        sg.total_score,
        sg.teacher_feedback,
        sg.graded_at,
        sg.updated_at,
        s.user_id AS learner_id,
        s.exercise_id,
        s.submission_type,
        s.writing_content,
        s.word_count,
        s.speaking_audio_url,
        s.audio_duration_seconds,
        s.status AS submission_status,
        s.submitted_at,
        u.username AS learner_name,
        u.email AS learner_email,
        e.title AS exercise_title,
        e.description AS exercise_description,
        e.skill_type,
        c.id AS course_id,
        c.title AS course_title,
        g.username AS grader_name,
        g.email AS grader_email
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      JOIN users u ON s.user_id = u.id
      JOIN exercises e ON s.exercise_id = e.id
      LEFT JOIN courses c ON e.course_id = c.id
      LEFT JOIN users g ON sg.grader_id = g.id
      WHERE sg.submission_id = ?
    `;
    const [rows] = await pool.query(sql, [submissionId]);
    return rows[0] || null;
  },

  /**
   * Lấy chi tiết điểm theo ID của bảng submission_grades
   */
  async findById(id) {
    const sql = `
      SELECT 
        sg.id,
        sg.submission_id,
        sg.grader_id,
        sg.grammar_score,
        sg.vocabulary_score,
        sg.fluency_coherence_score,
        sg.total_score,
        sg.teacher_feedback,
        sg.graded_at,
        sg.updated_at,
        s.user_id AS learner_id,
        s.exercise_id,
        s.submission_type,
        s.writing_content,
        s.word_count,
        s.speaking_audio_url,
        s.audio_duration_seconds,
        s.status AS submission_status,
        s.submitted_at,
        u.username AS learner_name,
        u.email AS learner_email,
        e.title AS exercise_title,
        e.description AS exercise_description,
        e.skill_type,
        c.id AS course_id,
        c.title AS course_title,
        g.username AS grader_name
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      JOIN users u ON s.user_id = u.id
      JOIN exercises e ON s.exercise_id = e.id
      LEFT JOIN courses c ON e.course_id = c.id
      LEFT JOIN users g ON sg.grader_id = g.id
      WHERE sg.id = ?
    `;
    const [rows] = await pool.query(sql, [id]);
    return rows[0] || null;
  },

  /**
   * Lấy danh sách điểm cho nhiều bài nộp có bộ lọc (WBS 9.3)
   */
  async findGrades({
    courseId = null,
    exerciseId = null,
    userId = null,
    submissionType = null,
    keyword = null,
    page = 1,
    limit = 10
  }) {
    const offset = (Number(page) - 1) * Number(limit);
    const conditions = [];
    const params = [];

    if (courseId) {
      conditions.push('e.course_id = ?');
      params.push(courseId);
    }

    if (exerciseId) {
      conditions.push('s.exercise_id = ?');
      params.push(exerciseId);
    }

    if (userId) {
      conditions.push('s.user_id = ?');
      params.push(userId);
    }

    if (submissionType) {
      conditions.push('s.submission_type = ?');
      params.push(submissionType);
    }

    if (keyword && keyword.trim()) {
      conditions.push('(u.username LIKE ? OR e.title LIKE ? OR sg.teacher_feedback LIKE ?)');
      const like = `%${keyword.trim()}%`;
      params.push(like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countSql = `
      SELECT COUNT(*) AS total
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      JOIN users u ON s.user_id = u.id
      JOIN exercises e ON s.exercise_id = e.id
      ${whereClause}
    `;
    const [countRows] = await pool.query(countSql, params);
    const total = countRows[0]?.total || 0;

    const dataSql = `
      SELECT 
        sg.id,
        sg.submission_id,
        sg.grader_id,
        sg.grammar_score,
        sg.vocabulary_score,
        sg.fluency_coherence_score,
        sg.total_score,
        sg.teacher_feedback,
        sg.graded_at,
        sg.updated_at,
        s.user_id AS learner_id,
        s.exercise_id,
        s.submission_type,
        s.writing_content,
        s.word_count,
        s.speaking_audio_url,
        s.audio_duration_seconds,
        s.submitted_at,
        u.username AS learner_name,
        u.email AS learner_email,
        e.title AS exercise_title,
        e.skill_type,
        c.title AS course_title,
        g.username AS grader_name
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      JOIN users u ON s.user_id = u.id
      JOIN exercises e ON s.exercise_id = e.id
      LEFT JOIN courses c ON e.course_id = c.id
      LEFT JOIN users g ON sg.grader_id = g.id
      ${whereClause}
      ORDER BY sg.graded_at DESC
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
   * Tạo hoặc cập nhật điểm bài nộp trong Database Transaction (WBS 9.4.3, 9.4.4)
   */
  async createOrUpdateGrade(
    {
      submissionId,
      graderId,
      grammarScore,
      vocabularyScore,
      fluencyCoherenceScore,
      totalScore,
      teacherFeedback
    },
    conn = null
  ) {
    const db = conn || pool;

    const sql = `
      INSERT INTO submission_grades (
        submission_id,
        grader_id,
        grammar_score,
        vocabulary_score,
        fluency_coherence_score,
        total_score,
        teacher_feedback
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        grader_id = VALUES(grader_id),
        grammar_score = VALUES(grammar_score),
        vocabulary_score = VALUES(vocabulary_score),
        fluency_coherence_score = VALUES(fluency_coherence_score),
        total_score = VALUES(total_score),
        teacher_feedback = VALUES(teacher_feedback),
        updated_at = CURRENT_TIMESTAMP
    `;

    const [result] = await db.query(sql, [
      submissionId,
      graderId,
      grammarScore,
      vocabularyScore,
      fluencyCoherenceScore,
      totalScore,
      teacherFeedback
    ]);

    // Đồng thời cập nhật trạng thái bảng submissions
    await db.query(
      `UPDATE submissions 
       SET status = 'graded', score = ?, feedback = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`,
      [totalScore, teacherFeedback, submissionId]
    );

    const gradeId = result.insertId || (await this.findBySubmissionId(submissionId))?.id;
    return gradeId;
  },

  /**
   * Sửa điểm của 1 bài nộp (WBS 9.5)
   */
  async updateGrade(
    id,
    { grammarScore, vocabularyScore, fluencyCoherenceScore, totalScore, teacherFeedback },
    conn = null
  ) {
    const db = conn || pool;

    // Lấy submission_id liên quan
    const [gradeRows] = await db.query('SELECT submission_id FROM submission_grades WHERE id = ?', [id]);
    if (gradeRows.length === 0) return false;
    const submissionId = gradeRows[0].submission_id;

    const sql = `
      UPDATE submission_grades
      SET grammar_score = ?,
          vocabulary_score = ?,
          fluency_coherence_score = ?,
          total_score = ?,
          teacher_feedback = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `;

    await db.query(sql, [
      grammarScore,
      vocabularyScore,
      fluencyCoherenceScore,
      totalScore,
      teacherFeedback,
      id
    ]);

    // Cập nhật bảng submissions
    await db.query(
      `UPDATE submissions
       SET score = ?, feedback = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [totalScore, teacherFeedback, submissionId]
    );

    return true;
  },

  /**
   * Xóa điểm của 1 bài nộp và chuyển status về 'submitted' (WBS 9.7)
   */
  async deleteGrade(id, conn = null) {
    const db = conn || pool;

    const [gradeRows] = await db.query('SELECT submission_id FROM submission_grades WHERE id = ?', [id]);
    if (gradeRows.length === 0) return false;
    const submissionId = gradeRows[0].submission_id;

    // Xóa khỏi submission_grades
    await db.query('DELETE FROM submission_grades WHERE id = ?', [id]);

    // Chuyển status submissions về 'submitted', đặt score và feedback về null
    await db.query(
      `UPDATE submissions
       SET status = 'submitted', score = NULL, feedback = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [submissionId]
    );

    return true;
  },

  /**
   * Tính điểm trung bình của 1 học viên cụ thể (WBS 9.8)
   */
  async getLearnerAverages(userId) {
    // 1. Điểm trung bình bài viết Writing
    const writingSql = `
      SELECT 
        AVG(sg.total_score) AS avg_writing,
        COUNT(sg.id) AS count_writing
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      WHERE s.user_id = ? AND s.submission_type = 'writing'
    `;
    const [writingRows] = await pool.query(writingSql, [userId]);

    // 2. Điểm trung bình bài nói Speaking
    const speakingSql = `
      SELECT 
        AVG(sg.total_score) AS avg_speaking,
        COUNT(sg.id) AS count_speaking
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      WHERE s.user_id = ? AND s.submission_type = 'speaking'
    `;
    const [speakingRows] = await pool.query(speakingSql, [userId]);

    // 3. Tổng thể
    const overallSql = `
      SELECT 
        AVG(sg.total_score) AS avg_overall,
        COUNT(sg.id) AS total_graded
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      WHERE s.user_id = ?
    `;
    const [overallRows] = await pool.query(overallSql, [userId]);

    // 4. Số bài đang chờ chấm
    const pendingSql = `
      SELECT COUNT(*) AS total_pending
      FROM submissions
      WHERE user_id = ? AND status = 'submitted'
    `;
    const [pendingRows] = await pool.query(pendingSql, [userId]);

    const avgWriting = writingRows[0]?.avg_writing ? Number(Number(writingRows[0].avg_writing).toFixed(2)) : 0;
    const avgSpeaking = speakingRows[0]?.avg_speaking ? Number(Number(speakingRows[0].avg_speaking).toFixed(2)) : 0;
    const avgOverall = overallRows[0]?.avg_overall ? Number(Number(overallRows[0].avg_overall).toFixed(2)) : 0;

    return {
      userId: Number(userId),
      avgWriting,
      countWriting: writingRows[0]?.count_writing || 0,
      avgSpeaking,
      countSpeaking: speakingRows[0]?.count_speaking || 0,
      avgOverall,
      totalGraded: overallRows[0]?.total_graded || 0,
      totalPending: pendingRows[0]?.total_pending || 0
    };
  },

  /**
   * Hiển thị danh sách điểm trung bình của nhiều học viên (WBS 9.9)
   */
  async getAllLearnersAverages({ page = 1, limit = 10, keyword = null }) {
    const offset = (Number(page) - 1) * Number(limit);
    const conditions = ["u.role = 'Learner'"];
    const params = [];

    if (keyword && keyword.trim()) {
      conditions.push('(u.username LIKE ? OR u.email LIKE ?)');
      const like = `%${keyword.trim()}%`;
      params.push(like, like);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const countSql = `
      SELECT COUNT(*) AS total
      FROM users u
      ${whereClause}
    `;
    const [countRows] = await pool.query(countSql, params);
    const total = countRows[0]?.total || 0;

    const dataSql = `
      SELECT 
        u.id AS user_id,
        u.username,
        u.email,
        ROUND(COALESCE(AVG(CASE WHEN s.submission_type = 'writing' THEN sg.total_score END), 0), 2) AS avg_writing,
        ROUND(COALESCE(AVG(CASE WHEN s.submission_type = 'speaking' THEN sg.total_score END), 0), 2) AS avg_speaking,
        ROUND(COALESCE(AVG(sg.total_score), 0), 2) AS avg_overall,
        COUNT(sg.id) AS total_graded,
        COUNT(CASE WHEN s.status = 'submitted' THEN 1 END) AS total_pending
      FROM users u
      LEFT JOIN submissions s ON u.id = s.user_id
      LEFT JOIN submission_grades sg ON s.id = sg.submission_id
      ${whereClause}
      GROUP BY u.id, u.username, u.email
      ORDER BY avg_overall DESC, total_graded DESC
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
   * Tổng hợp dữ liệu thống kê tiến độ học tập toàn diện (WBS 9.10)
   */
  async getLearnerProgressStats(userId) {
    // 1. Điểm 4 kỹ năng (Reading, Listening, Writing, Speaking)
    const writingSql = `
      SELECT ROUND(AVG(sg.total_score), 2) AS score
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      WHERE s.user_id = ? AND s.submission_type = 'writing'
    `;
    const [wRows] = await pool.query(writingSql, [userId]);

    const speakingSql = `
      SELECT ROUND(AVG(sg.total_score), 2) AS score
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      WHERE s.user_id = ? AND s.submission_type = 'speaking'
    `;
    const [sRows] = await pool.query(speakingSql, [userId]);

    // Reading & Listening lấy từ exam_attempts hoặc mặc định theo tỷ lệ
    const examSql = `
      SELECT 
        ROUND(AVG(score), 2) AS avg_exam,
        COUNT(*) AS total_exams
      FROM exam_attempts
      WHERE user_id = ? AND status IN ('submitted', 'timeout')
    `;
    const [examRows] = await pool.query(examSql, [userId]);

    const examScore = examRows[0]?.avg_exam ? Number(examRows[0].avg_exam) : null;
    const writingScore = wRows[0]?.score ? Number(wRows[0].score) : null;
    const speakingScore = sRows[0]?.score ? Number(sRows[0].score) : null;

    // 2. Từ vựng đã thuộc (mastered)
    const vocabSql = `
      SELECT COUNT(*) AS mastered_count
      FROM user_vocab_status
      WHERE user_id = ? AND status = 'mastered'
    `;
    const [vocabRows] = await pool.query(vocabSql, [userId]);

    // 3. Chuỗi ngày Streak từ learner_profiles
    const profileSql = `
      SELECT current_streak, target_level, daily_study_goal_minutes
      FROM learner_profiles
      WHERE user_id = ?
    `;
    const [profileRows] = await pool.query(profileSql, [userId]);

    // 4. Khóa học đã ghi danh & tiến độ
    const enrollSql = `
      SELECT 
        e.course_id,
        c.title AS course_title,
        c.level,
        e.progress_percentage,
        e.enrolled_at
      FROM enrollments e
      JOIN courses c ON e.course_id = c.id
      WHERE e.user_id = ?
    `;
    const [enrollRows] = await pool.query(enrollSql, [userId]);

    // 5. Lịch sử điểm gần đây (Timeline)
    const timelineSql = `
      SELECT 
        sg.id,
        sg.total_score,
        s.submission_type,
        e.title AS exercise_title,
        sg.graded_at
      FROM submission_grades sg
      JOIN submissions s ON sg.submission_id = s.id
      JOIN exercises e ON s.exercise_id = e.id
      WHERE s.user_id = ?
      ORDER BY sg.graded_at ASC
      LIMIT 10
    `;
    const [timelineRows] = await pool.query(timelineSql, [userId]);

    return {
      userId: Number(userId),
      skills: {
        Reading: examScore !== null ? examScore : 75,
        Listening: examScore !== null ? examScore : 70,
        Writing: writingScore !== null ? writingScore : 65,
        Speaking: speakingScore !== null ? speakingScore : 68
      },
      masteredVocabCount: vocabRows[0]?.mastered_count || 0,
      streak: profileRows[0]?.current_streak || 0,
      targetLevel: profileRows[0]?.target_level || 'A1',
      dailyGoalMinutes: profileRows[0]?.daily_study_goal_minutes || 30,
      enrollments: enrollRows,
      recentGrades: timelineRows
    };
  },

  /**
   * Tìm chứng chỉ đã cấp cho học viên theo khóa học
   */
  async findCertificate(userId, courseId) {
    const sql = `
      SELECT 
        cert.id,
        cert.certificate_code,
        cert.user_id,
        cert.course_id,
        cert.average_score,
        cert.issued_at,
        u.username AS learner_name,
        u.email AS learner_email,
        c.title AS course_title,
        c.level AS course_level
      FROM certificates cert
      JOIN users u ON cert.user_id = u.id
      JOIN courses c ON cert.course_id = c.id
      WHERE cert.user_id = ? AND cert.course_id = ?
    `;
    const [rows] = await pool.query(sql, [userId, courseId]);
    return rows[0] || null;
  },

  /**
   * Tạo bản ghi chứng chỉ hoàn thành khóa học (WBS 9.11)
   */
  async createCertificate({ certificateCode, userId, courseId, averageScore }) {
    const sql = `
      INSERT INTO certificates (certificate_code, user_id, course_id, average_score)
      VALUES (?, ?, ?, ?)
    `;
    const [result] = await pool.query(sql, [certificateCode, userId, courseId, averageScore]);
    return result.insertId;
  }
};

module.exports = gradeModel;
