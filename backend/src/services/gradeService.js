const { pool } = require('../config/db');
const gradeModel = require('../models/gradeModel');

/**
 * Service xử lý logic nghiệp vụ cho Phân hệ 9.0: Quản lý điểm học tập & Chứng chỉ
 */
const gradeService = {
  /**
   * Tính tổng điểm từ các điểm thành phần (Grammar, Vocabulary, Fluency/Coherence)
   */
  calculateTotalScore(grammar, vocabulary, fluencyCoherence) {
    const g = Number(grammar) || 0;
    const v = Number(vocabulary) || 0;
    const f = Number(fluencyCoherence) || 0;
    return Number(((g + v + f) / 3).toFixed(2));
  },

  /**
   * Xem điểm và nhận xét của 1 bài nộp (WBS 9.2)
   */
  async getGradeBySubmissionId(submissionId, user) {
    const grade = await gradeModel.findBySubmissionId(submissionId);
    if (!grade) {
      const error = new Error('Bài nộp này chưa được chấm điểm hoặc không tồn tại');
      error.statusCode = 404;
      throw error;
    }

    // Kiểm tra phân quyền: Học viên chỉ được xem điểm bài nộp của mình
    if (!['Admin', 'Teacher'].includes(user.role) && grade.learner_id !== user.userId) {
      const error = new Error('Bạn không có quyền xem điểm của bài nộp này');
      error.statusCode = 403;
      throw error;
    }

    return grade;
  },

  /**
   * Xem danh sách điểm của nhiều bài nộp (WBS 9.3)
   */
  async getGrades(query, user) {
    const { courseId, exerciseId, userId, submissionType, keyword, page = 1, limit = 10 } = query;

    // Học viên chỉ được xem điểm các bài nộp của mình
    const targetUserId = !['Admin', 'Teacher'].includes(user.role) ? user.userId : (userId || null);

    return await gradeModel.findGrades({
      courseId: courseId ? Number(courseId) : null,
      exerciseId: exerciseId ? Number(exerciseId) : null,
      userId: targetUserId ? Number(targetUserId) : null,
      submissionType: submissionType || null,
      keyword: keyword || null,
      page: Number(page),
      limit: Number(limit)
    });
  },

  /**
   * Giảng viên chấm điểm bài nộp trong Database Transaction (WBS 9.4.3, 9.4.4)
   */
  async gradeSubmission({
    submissionId,
    graderId,
    grammarScore,
    vocabularyScore,
    fluencyCoherenceScore,
    teacherFeedback = ''
  }) {
    if (!submissionId) {
      const error = new Error('ID bài nộp không được để trống');
      error.statusCode = 400;
      throw error;
    }

    const g = Number(grammarScore);
    const v = Number(vocabularyScore);
    const f = Number(fluencyCoherenceScore);

    if (isNaN(g) || g < 0 || g > 100 || isNaN(v) || v < 0 || v > 100 || isNaN(f) || f < 0 || f > 100) {
      const error = new Error('Các điểm thành phần (Grammar, Vocabulary, Fluency) phải từ 0 đến 100');
      error.statusCode = 400;
      throw error;
    }

    const totalScore = this.calculateTotalScore(g, v, f);

    // Bắt đầu Transaction
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Kiểm tra bài nộp tồn tại
      const [subRows] = await connection.query('SELECT id FROM submissions WHERE id = ?', [submissionId]);
      if (subRows.length === 0) {
        const error = new Error('Không tìm thấy bài nộp');
        error.statusCode = 404;
        throw error;
      }

      const gradeId = await gradeModel.createOrUpdateGrade(
        {
          submissionId: Number(submissionId),
          graderId: Number(graderId),
          grammarScore: g,
          vocabularyScore: v,
          fluencyCoherenceScore: f,
          totalScore,
          teacherFeedback: teacherFeedback ? teacherFeedback.trim() : ''
        },
        connection
      );

      await connection.commit();
      return await gradeModel.findById(gradeId);
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Sửa điểm của 1 bài nộp trong Transaction (WBS 9.5)
   */
  async updateGrade(
    id,
    { grammarScore, vocabularyScore, fluencyCoherenceScore, teacherFeedback = '' }
  ) {
    const existing = await gradeModel.findById(id);
    if (!existing) {
      const error = new Error('Không tìm thấy bản ghi điểm');
      error.statusCode = 404;
      throw error;
    }

    const g = grammarScore !== undefined ? Number(grammarScore) : Number(existing.grammar_score);
    const v = vocabularyScore !== undefined ? Number(vocabularyScore) : Number(existing.vocabulary_score);
    const f = fluencyCoherenceScore !== undefined ? Number(fluencyCoherenceScore) : Number(existing.fluency_coherence_score);

    if (isNaN(g) || g < 0 || g > 100 || isNaN(v) || v < 0 || v > 100 || isNaN(f) || f < 0 || f > 100) {
      const error = new Error('Các điểm thành phần phải là số từ 0 đến 100');
      error.statusCode = 400;
      throw error;
    }

    const totalScore = this.calculateTotalScore(g, v, f);

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await gradeModel.updateGrade(
        id,
        {
          grammarScore: g,
          vocabularyScore: v,
          fluencyCoherenceScore: f,
          totalScore,
          teacherFeedback: teacherFeedback !== undefined ? teacherFeedback.trim() : existing.teacher_feedback
        },
        connection
      );

      await connection.commit();
      return await gradeModel.findById(id);
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Sửa điểm hàng loạt cho nhiều bài nộp trong một Transaction (WBS 9.6)
   */
  async bulkUpdateGrades(gradesList) {
    if (!Array.isArray(gradesList) || gradesList.length === 0) {
      const error = new Error('Danh sách điểm cập nhật hàng loạt không được để trống');
      error.statusCode = 400;
      throw error;
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      let updatedCount = 0;
      for (const item of gradesList) {
        if (!item.id) continue;

        const g = Number(item.grammar_score) || 0;
        const v = Number(item.vocabulary_score) || 0;
        const f = Number(item.fluency_coherence_score) || 0;
        const totalScore = this.calculateTotalScore(g, v, f);

        const ok = await gradeModel.updateGrade(
          item.id,
          {
            grammarScore: g,
            vocabularyScore: v,
            fluencyCoherenceScore: f,
            totalScore,
            teacherFeedback: item.teacher_feedback ? item.teacher_feedback.trim() : ''
          },
          connection
        );

        if (ok) updatedCount++;
      }

      await connection.commit();
      return { updatedCount, totalRequested: gradesList.length };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Xóa điểm của 1 bài nộp và chuyển trạng thái bài về 'submitted' (WBS 9.7)
   */
  async deleteGrade(id) {
    const existing = await gradeModel.findById(id);
    if (!existing) {
      const error = new Error('Không tìm thấy bản ghi điểm');
      error.statusCode = 404;
      throw error;
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await gradeModel.deleteGrade(id, connection);
      await connection.commit();
      return { id: Number(id), message: 'Đã xóa điểm và khôi phục trạng thái bài nộp về chờ chấm' };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Tính điểm trung bình của 1 học viên (WBS 9.8)
   */
  async getLearnerAverages(userId, currentUser) {
    if (!['Admin', 'Teacher'].includes(currentUser.role) && currentUser.userId !== Number(userId)) {
      const error = new Error('Bạn không có quyền xem bảng điểm của học viên khác');
      error.statusCode = 403;
      throw error;
    }

    return await gradeModel.getLearnerAverages(userId);
  },

  /**
   * Hiển thị danh sách điểm trung bình của nhiều học viên (WBS 9.9)
   */
  async getAllLearnersAverages(query) {
    const { page = 1, limit = 10, keyword } = query;
    return await gradeModel.getAllLearnersAverages({
      page: Number(page),
      limit: Number(limit),
      keyword
    });
  },

  /**
   * Tổng hợp thống kê tiến độ học tập toàn diện (WBS 9.10)
   */
  async getLearnerProgressStats(userId, currentUser) {
    if (!['Admin', 'Teacher'].includes(currentUser.role) && currentUser.userId !== Number(userId)) {
      const error = new Error('Bạn không có quyền xem thống kê của học viên khác');
      error.statusCode = 403;
      throw error;
    }

    return await gradeModel.getLearnerProgressStats(userId);
  },

  /**
   * Kiểm tra điều kiện hoàn thành và cấp chứng chỉ khóa học (WBS 9.11)
   */
  async issueCertificate({ userId, courseId }) {
    if (!userId || !courseId) {
      const error = new Error('Thông tin học viên và khóa học không được để trống');
      error.statusCode = 400;
      throw error;
    }

    // 1. Kiểm tra học viên đã ghi danh vào khóa học chưa
    const [enrollRows] = await pool.query(
      'SELECT id, progress_percentage FROM enrollments WHERE user_id = ? AND course_id = ?',
      [userId, courseId]
    );

    if (enrollRows.length === 0) {
      const error = new Error('Học viên chưa đăng ký tham gia khóa học này');
      error.statusCode = 400;
      throw error;
    }

    // 2. Kiểm tra xem đã cấp chứng chỉ trước đó chưa
    const existingCert = await gradeModel.findCertificate(userId, courseId);
    if (existingCert) {
      return {
        isNew: false,
        certificate: existingCert,
        message: 'Chứng chỉ khóa học đã được cấp trước đó'
      };
    }

    // 3. Tính điểm trung bình của học viên trong khóa học này
    const [scoreRows] = await pool.query(
      `SELECT AVG(sg.total_score) AS avg_score
       FROM submission_grades sg
       JOIN submissions s ON sg.submission_id = s.id
       JOIN exercises e ON s.exercise_id = e.id
       WHERE s.user_id = ? AND e.course_id = ?`,
      [userId, courseId]
    );

    let averageScore = 80.0; // Điểm chuẩn mặc định nếu hoàn thành lộ trình
    if (scoreRows[0]?.avg_score) {
      averageScore = Number(Number(scoreRows[0].avg_score).toFixed(2));
    }

    // 4. Sinh mã chứng nhận duy nhất
    const uniqueSuffix = Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 6).toUpperCase();
    const certificateCode = `CERT-C${courseId}-U${userId}-${uniqueSuffix}`;

    const certId = await gradeModel.createCertificate({
      certificateCode,
      userId: Number(userId),
      courseId: Number(courseId),
      averageScore
    });

    const newCert = await gradeModel.findCertificate(userId, courseId);

    // Cập nhật tiến độ khóa học lên 100% nếu chưa đạt
    await pool.query(
      'UPDATE enrollments SET progress_percentage = 100.00 WHERE user_id = ? AND course_id = ?',
      [userId, courseId]
    );

    return {
      isNew: true,
      certificateId: certId,
      certificate: newCert,
      message: 'Cấp chứng nhận hoàn thành khóa học thành công!'
    };
  }
};

module.exports = gradeService;
