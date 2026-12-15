const { pool } = require('../config/db');

/**
 * Model quản lý dữ liệu Đề thi thử (exams), Câu hỏi đề thi (exam_questions),
 * và Lượt làm bài thi (exam_attempts, exam_attempt_answers).
 */
const examModel = {
  /**
   * Lấy danh sách đề thi kèm lọc theo loại đề, tìm kiếm và phân trang (WBS 7.2)
   */
  async findExams({
    examType,
    keyword,
    isPublished = null,
    page = 1,
    limit = 20
  }) {
    let baseSql = `
      FROM exams e
      LEFT JOIN courses c ON e.course_id = c.id
    `;

    const whereClauses = [];
    const params = [];
    const countParams = [];

    if (examType) {
      whereClauses.push('e.exam_type = ?');
      params.push(examType);
      countParams.push(examType);
    }

    if (isPublished !== null && isPublished !== undefined) {
      whereClauses.push('e.is_published = ?');
      params.push(isPublished ? 1 : 0);
      countParams.push(isPublished ? 1 : 0);
    }

    if (keyword && keyword.trim()) {
      const searchTerm = `%${keyword.trim()}%`;
      whereClauses.push('(e.title LIKE ? OR e.description LIKE ?)');
      params.push(searchTerm, searchTerm);
      countParams.push(searchTerm, searchTerm);
    }

    const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(' AND ')}` : '';

    // Đếm tổng số bản ghi
    const countSql = `SELECT COUNT(e.id) AS total ${baseSql} ${whereSql}`;
    const [countRows] = await pool.query(countSql, countParams);
    const totalCount = countRows[0]?.total || 0;

    // Phân trang
    const offset = (Number(page) - 1) * Number(limit);
    const selectSql = `
      SELECT 
        e.id,
        e.course_id,
        e.title,
        e.description,
        e.exam_type,
        e.duration_minutes,
        e.total_questions,
        e.passing_score,
        e.is_published,
        e.created_at,
        e.updated_at,
        c.title AS course_title,
        (SELECT COUNT(ea.id) FROM exam_attempts ea WHERE ea.exam_id = e.id AND ea.status IN ('submitted', 'timeout')) AS total_attempts
      ${baseSql}
      ${whereSql}
      ORDER BY e.id DESC
      LIMIT ? OFFSET ?
    `;

    params.push(Number(limit), Number(offset));
    const [rows] = await pool.query(selectSql, params);

    return {
      items: rows,
      totalCount,
      currentPage: Number(page),
      totalPages: Math.ceil(totalCount / Number(limit)) || 1
    };
  },

  /**
   * Lấy chi tiết thông tin 1 đề thi
   */
  async findExamById(id) {
    const sql = `
      SELECT 
        e.id,
        e.course_id,
        e.title,
        e.description,
        e.exam_type,
        e.duration_minutes,
        e.total_questions,
        e.passing_score,
        e.is_published,
        e.created_at,
        e.updated_at,
        c.title AS course_title
      FROM exams e
      LEFT JOIN courses c ON e.course_id = c.id
      WHERE e.id = ?
    `;
    const [rows] = await pool.query(sql, [Number(id)]);
    return rows[0] || null;
  },

  /**
   * Lấy danh sách câu hỏi kèm các lựa chọn (options) trong 1 đề thi.
   * Nếu hideAnswers = true (khi học viên đang làm bài), ẩn correct_answer và explanation_vi để bảo mật.
   */
  /**
   * Lấy các nhóm câu (question_groups) của danh sách câu hỏi -> { [groupId]: group }.
   * hideAnswers = true: bỏ transcript và bản dịch (lộ đáp án khi đang làm bài).
   */
  async findGroupsMap(questions, hideAnswers = false) {
    const groupIds = [...new Set(questions.map((q) => q.group_id).filter(Boolean))];
    if (groupIds.length === 0) return {};
    const groupFields = hideAnswers
      ? 'id, toeic_part, passage_html, audio_url, image_urls'
      : 'id, toeic_part, passage_html, audio_url, image_urls, transcript, translation_vi';
    const [groups] = await pool.query(`SELECT ${groupFields} FROM question_groups WHERE id IN (?)`, [groupIds]);
    const groupMap = {};
    for (const g of groups) {
      groupMap[g.id] = {
        ...g,
        image_urls: typeof g.image_urls === 'string' ? JSON.parse(g.image_urls) : g.image_urls || []
      };
    }
    return groupMap;
  },

  async findExamQuestions(examId, hideAnswers = false) {
    const selectFields = hideAnswers
      ? `
        q.id,
        q.question_text,
        q.question_type,
        q.toeic_part,
        q.audio_url,
        q.image_url,
        q.group_id,
        q.question_number,
        eq.order_index
      `
      : `
        q.id,
        q.question_text,
        q.question_type,
        q.toeic_part,
        q.audio_url,
        q.image_url,
        q.correct_answer,
        q.explanation_vi,
        q.group_id,
        q.question_number,
        q.transcript,
        eq.order_index
      `;

    const sql = `
      SELECT ${selectFields}
      FROM exam_questions eq
      JOIN questions q ON eq.question_id = q.id
      WHERE eq.exam_id = ?
      ORDER BY eq.order_index ASC, q.id ASC
    `;

    const [questions] = await pool.query(sql, [Number(examId)]);
    if (questions.length === 0) return [];

    const questionIds = questions.map((q) => q.id);
    const placeholders = questionIds.map(() => '?').join(',');

    const optionsFields = hideAnswers
      ? 'id, question_id, option_label, option_text'
      : 'id, question_id, option_label, option_text, is_correct';

    const [options] = await pool.query(
      `SELECT ${optionsFields} FROM question_options WHERE question_id IN (${placeholders}) ORDER BY question_id ASC, option_label ASC`,
      questionIds
    );

    // Ghép options vào từng câu hỏi
    const optionsMap = {};
    for (const opt of options) {
      if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
      optionsMap[opt.question_id].push(opt);
    }

    // Nhóm câu hỏi dùng chung đoạn văn/audio/ảnh (Part 3, 4, 6, 7). Transcript lộ đáp án nên ẩn khi đang làm bài.
    const groupMap = await this.findGroupsMap(questions, hideAnswers);

    return questions.map((q) => ({
      ...q,
      options: optionsMap[q.id] || [],
      group: q.group_id ? groupMap[q.group_id] || null : null
    }));
  },

  /**
   * Tạo 1 đề thi mới kèm gán câu hỏi trong Database Transaction (WBS 7.3.3, 7.3.4)
   */
  async createExam(examData, questionIds = []) {
    const {
      courseId,
      title,
      description,
      examType = 'mock_toeic',
      durationMinutes = 60,
      passingScore = 50.0,
      isPublished = true
    } = examData;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const insertExamSql = `
        INSERT INTO exams (
          course_id,
          title,
          description,
          exam_type,
          duration_minutes,
          total_questions,
          passing_score,
          is_published
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const [examResult] = await connection.query(insertExamSql, [
        courseId || null,
        title.trim(),
        description ? description.trim() : null,
        examType,
        Number(durationMinutes) || 60,
        questionIds.length,
        Number(passingScore) || 50.0,
        isPublished ? 1 : 0
      ]);

      const examId = examResult.insertId;

      if (questionIds.length > 0) {
        const values = questionIds.map((qId, index) => [examId, Number(qId), index + 1]);
        await connection.query(
          'INSERT INTO exam_questions (exam_id, question_id, order_index) VALUES ?',
          [values]
        );
      }

      await connection.commit();
      return examId;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Cập nhật thông tin đề thi và danh sách câu hỏi (WBS 7.4)
   */
  async updateExam(id, examData, questionIds = null) {
    const {
      courseId,
      title,
      description,
      examType,
      durationMinutes,
      passingScore,
      isPublished
    } = examData;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const updateSql = `
        UPDATE exams
        SET
          course_id = COALESCE(?, course_id),
          title = COALESCE(?, title),
          description = COALESCE(?, description),
          exam_type = COALESCE(?, exam_type),
          duration_minutes = COALESCE(?, duration_minutes),
          passing_score = COALESCE(?, passing_score),
          is_published = COALESCE(?, is_published)
        WHERE id = ?
      `;

      await connection.query(updateSql, [
        courseId !== undefined ? courseId : null,
        title !== undefined ? title.trim() : null,
        description !== undefined ? description.trim() : null,
        examType !== undefined ? examType : null,
        durationMinutes !== undefined ? Number(durationMinutes) : null,
        passingScore !== undefined ? Number(passingScore) : null,
        isPublished !== undefined ? (isPublished ? 1 : 0) : null,
        Number(id)
      ]);

      if (Array.isArray(questionIds)) {
        await connection.query('DELETE FROM exam_questions WHERE exam_id = ?', [Number(id)]);

        if (questionIds.length > 0) {
          const values = questionIds.map((qId, index) => [Number(id), Number(qId), index + 1]);
          await connection.query(
            'INSERT INTO exam_questions (exam_id, question_id, order_index) VALUES ?',
            [values]
          );
        }

        await connection.query('UPDATE exams SET total_questions = ? WHERE id = ?', [
          questionIds.length,
          Number(id)
        ]);
      }

      await connection.commit();
      return true;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Xóa 1 đề thi (WBS 7.5)
   */
  async deleteExam(id) {
    const [result] = await pool.query('DELETE FROM exams WHERE id = ?', [Number(id)]);
    return result.affectedRows > 0;
  },

  /**
   * Rút trích câu hỏi ngẫu nhiên từ ngân hàng câu hỏi (WBS 7.3.4)
   */
  async getRandomQuestions({ toeicPart, count, excludeIds = [] }) {
    let sql = "SELECT id FROM questions WHERE ai_review_status = 'approved'";
    const params = [];

    if (toeicPart && toeicPart !== 'All') {
      sql += ' AND toeic_part = ?';
      params.push(toeicPart);
    }

    if (excludeIds.length > 0) {
      const placeholders = excludeIds.map(() => '?').join(',');
      sql += ` AND id NOT IN (${placeholders})`;
      params.push(...excludeIds);
    }

    sql += ' ORDER BY RAND() LIMIT ?';
    params.push(Number(count));

    const [rows] = await pool.query(sql, params);
    return rows.map((r) => r.id);
  },

  /**
   * Bắt đầu lượt làm bài thi mới (WBS 7.6)
   */
  async createAttempt(userId, examId) {
    const exam = await this.findExamById(examId);
    if (!exam) return null;

    const sql = `
      INSERT INTO exam_attempts (
        user_id,
        exam_id,
        started_at,
        score,
        correct_count,
        total_questions,
        status
      ) VALUES (?, ?, CURRENT_TIMESTAMP, 0.00, 0, ?, 'in_progress')
    `;

    const [result] = await pool.query(sql, [
      Number(userId),
      Number(examId),
      exam.total_questions || 0
    ]);

    return {
      attemptId: result.insertId,
      startedAt: new Date().toISOString()
    };
  },

  /**
   * Lấy chi tiết thông tin lượt làm bài thi
   */
  async findAttemptById(attemptId) {
    const sql = `
      SELECT 
        ea.id,
        ea.user_id,
        ea.exam_id,
        ea.started_at,
        ea.submitted_at,
        ea.score,
        ea.correct_count,
        ea.total_questions,
        ea.recommended_level,
        ea.status,
        TIMESTAMPDIFF(SECOND, ea.started_at, CURRENT_TIMESTAMP) AS elapsed_seconds,
        e.title AS exam_title,
        e.exam_type,
        e.duration_minutes,
        e.passing_score
      FROM exam_attempts ea
      JOIN exams e ON ea.exam_id = e.id
      WHERE ea.id = ?
    `;
    const [rows] = await pool.query(sql, [Number(attemptId)]);
    return rows[0] || null;
  },

  /**
   * Lưu kết quả thi và chi tiết từng đáp án học viên chọn trong Transaction (WBS 7.6.4 & 7.7)
   */
  async saveAttemptSubmission(attemptId, submissionData) {
    const {
      score,
      correctCount,
      totalQuestions,
      recommendedLevel,
      status,
      answers
    } = submissionData;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // 1. Cập nhật bảng exam_attempts
      const updateAttemptSql = `
        UPDATE exam_attempts
        SET
          submitted_at = CURRENT_TIMESTAMP,
          score = ?,
          correct_count = ?,
          total_questions = ?,
          recommended_level = ?,
          status = ?
        WHERE id = ?
      `;

      await connection.query(updateAttemptSql, [
        Number(score),
        Number(correctCount),
        Number(totalQuestions),
        recommendedLevel || null,
        status,
        Number(attemptId)
      ]);

      // 2. Lưu chi tiết câu trả lời vào exam_attempt_answers
      if (answers && answers.length > 0) {
        const values = answers.map((ans) => [
          Number(attemptId),
          Number(ans.questionId),
          ans.selectedAnswer || null,
          ans.isCorrect ? 1 : 0
        ]);

        const insertAnswersSql = `
          INSERT INTO exam_attempt_answers (
            attempt_id,
            question_id,
            selected_answer,
            is_correct
          ) VALUES ?
          ON DUPLICATE KEY UPDATE
            selected_answer = VALUES(selected_answer),
            is_correct = VALUES(is_correct)
        `;

        await connection.query(insertAnswersSql, [values]);
      }

      await connection.commit();
      return true;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Lấy lịch sử làm bài thi của học viên (WBS 7.8)
   */
  async findUserAttempts(userId) {
    const sql = `
      SELECT 
        ea.id,
        ea.exam_id,
        ea.started_at,
        ea.submitted_at,
        ea.score,
        ea.correct_count,
        ea.total_questions,
        ea.recommended_level,
        ea.status,
        e.title AS exam_title,
        e.exam_type,
        e.duration_minutes,
        e.passing_score
      FROM exam_attempts ea
      JOIN exams e ON ea.exam_id = e.id
      WHERE ea.user_id = ?
      ORDER BY ea.id DESC
    `;
    const [rows] = await pool.query(sql, [Number(userId)]);
    return rows;
  },

  /**
   * Xem lại chi tiết bài thi đã làm (đáp án đã chọn, đáp án đúng, giải thích ngữ pháp) (WBS 7.8)
   */
  async findAttemptReview(attemptId) {
    const attempt = await this.findAttemptById(attemptId);
    if (!attempt) return null;

    const sql = `
      SELECT 
        q.id,
        q.question_text,
        q.question_type,
        q.toeic_part,
        q.audio_url,
        q.image_url,
        q.correct_answer,
        q.explanation_vi,
        q.group_id,
        q.question_number,
        q.transcript,
        eq.order_index,
        eaa.selected_answer,
        COALESCE(eaa.is_correct, 0) AS is_correct
      FROM exam_questions eq
      JOIN questions q ON eq.question_id = q.id
      LEFT JOIN exam_attempt_answers eaa ON eaa.question_id = q.id AND eaa.attempt_id = ?
      WHERE eq.exam_id = ?
      ORDER BY eq.order_index ASC, q.id ASC
    `;

    const [questions] = await pool.query(sql, [Number(attemptId), Number(attempt.exam_id)]);

    if (questions.length === 0) {
      return { attempt, questions: [] };
    }

    const questionIds = questions.map((q) => q.id);
    const placeholders = questionIds.map(() => '?').join(',');

    const [options] = await pool.query(
      `SELECT id, question_id, option_label, option_text, is_correct 
       FROM question_options 
       WHERE question_id IN (${placeholders}) 
       ORDER BY question_id ASC, option_label ASC`,
      questionIds
    );

    const optionsMap = {};
    for (const opt of options) {
      if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
      optionsMap[opt.question_id].push(opt);
    }

    const groupMap = await this.findGroupsMap(questions, false);

    const questionsWithDetails = questions.map((q) => ({
      ...q,
      is_correct: Boolean(q.is_correct),
      options: optionsMap[q.id] || [],
      group: q.group_id ? groupMap[q.group_id] || null : null
    }));

    return {
      attempt,
      questions: questionsWithDetails
    };
  },

  /**
   * Lấy danh sách khóa học gợi ý phù hợp với trình độ CEFR của bài kiểm tra đầu vào (WBS 7.7.4)
   */
  async findRecommendedCourses(level) {
    if (!level) return [];
    const sql = `
      SELECT id, title, description, level, thumbnail_url
      FROM courses
      WHERE level = ? AND is_published = 1
      ORDER BY id ASC
      LIMIT 4
    `;
    const [rows] = await pool.query(sql, [level]);
    return rows;
  },

  /**
   * Tìm kiếm câu hỏi trong ngân hàng đề thi
   */
  async findQuestions({ toeicPart, keyword, page = 1, limit = 50 }) {
    let sql = 'FROM questions q WHERE 1=1';
    const params = [];
    const countParams = [];

    if (toeicPart && toeicPart !== 'All') {
      sql += ' AND q.toeic_part = ?';
      params.push(toeicPart);
      countParams.push(toeicPart);
    }

    if (keyword && keyword.trim()) {
      sql += ' AND q.question_text LIKE ?';
      params.push(`%${keyword.trim()}%`);
      countParams.push(`%${keyword.trim()}%`);
    }

    const [countRows] = await pool.query(`SELECT COUNT(q.id) as total ${sql}`, countParams);
    const totalCount = countRows[0]?.total || 0;

    const offset = (Number(page) - 1) * Number(limit);
    const selectSql = `
      SELECT q.id, q.question_text, q.question_type, q.toeic_part, q.audio_url, q.image_url, q.correct_answer, q.explanation_vi
      ${sql}
      ORDER BY q.id DESC
      LIMIT ? OFFSET ?
    `;
    params.push(Number(limit), Number(offset));

    const [questions] = await pool.query(selectSql, params);

    return {
      items: questions,
      totalCount
    };
  },

  /**
   * Thêm 1 câu hỏi mới vào ngân hàng câu hỏi
   */
  async createQuestion(questionData, options = []) {
    const {
      exerciseId,
      questionText,
      questionType = 'multiple_choice',
      toeicPart = 'Part5',
      audioUrl,
      imageUrl,
      correctAnswer,
      explanationVi,
      isAiGenerated = false,
      cefrLevel = null,
      topic = null,
      aiReviewStatus = 'approved',
      rawAiJson = null
    } = questionData;

    const serializedRawAiJson =
      rawAiJson === null || rawAiJson === undefined
        ? null
        : typeof rawAiJson === 'string'
          ? rawAiJson
          : JSON.stringify(rawAiJson);

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const sql = `
        INSERT INTO questions (
          exercise_id,
          question_text,
          question_type,
          toeic_part,
          audio_url,
          image_url,
          correct_answer,
          explanation_vi,
          is_ai_generated,
          cefr_level,
          topic,
          ai_review_status,
          raw_ai_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const [res] = await connection.query(sql, [
        exerciseId || null,
        questionText.trim(),
        questionType,
        toeicPart,
        audioUrl || null,
        imageUrl || null,
        correctAnswer.trim().toUpperCase(),
        explanationVi ? explanationVi.trim() : null,
        isAiGenerated ? 1 : 0,
        cefrLevel || null,
        topic ? topic.trim() : null,
        aiReviewStatus || 'approved',
        serializedRawAiJson
      ]);

      const questionId = res.insertId;

      if (options.length > 0) {
        const optionValues = options.map((opt) => [
          questionId,
          opt.optionLabel.trim().toUpperCase(),
          opt.optionText.trim(),
          opt.isCorrect ? 1 : 0
        ]);

        await connection.query(
          'INSERT INTO question_options (question_id, option_label, option_text, is_correct) VALUES ?',
          [optionValues]
        );
      }

      await connection.commit();
      return questionId;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }
};

module.exports = examModel;
