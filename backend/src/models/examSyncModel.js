const { pool } = require('../config/db');

/**
 * Model thao tác CSDL cho tính năng Tự động đồng bộ đề thi (Auto-Sync Exam).
 */
const examSyncModel = {
  /**
   * Kiểm tra danh sách source_exam_id đã tồn tại trong bảng exams.
   * @param {string[]} sourceIds
   * @returns {Promise<Array<{id: number, source_exam_id: string, checksum_hash: string|null}>>}
   */
  async findExistingSourceIds(sourceIds) {
    if (!Array.isArray(sourceIds) || sourceIds.length === 0) {
      return [];
    }

    const placeholders = sourceIds.map(() => '?').join(',');
    const sql = `
      SELECT id, source_exam_id, checksum_hash
      FROM exams
      WHERE source_exam_id IN (${placeholders})
    `;

    const [rows] = await pool.query(sql, sourceIds);
    return rows;
  },

  /**
   * Lưu đề thi đồng bộ mới kèm toàn bộ câu hỏi, đáp án và liên kết exam_questions trong Transaction.
   * @param {Object} examData
   * @param {Array} questions
   * @returns {Promise<{examId: number, totalQuestions: number}>}
   */
  async saveSyncedExamWithQuestions(examData, questions = []) {
    const {
      source_exam_id: sourceExamId,
      checksum_hash: checksumHash,
      source_url: sourceUrl,
      title,
      description = null,
      exam_type: examType = 'mock_toeic',
      duration_minutes: durationMinutes = 60,
      passing_score: passingScore = 50.0,
      is_published: isPublished = true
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
          is_published,
          source_exam_id,
          checksum_hash,
          source_url,
          is_auto_synced
        ) VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `;

      const [examResult] = await connection.query(insertExamSql, [
        title.trim(),
        description ? description.trim() : null,
        examType,
        Number(durationMinutes) || 60,
        questions.length,
        Number(passingScore) || 50.0,
        isPublished ? 1 : 0,
        sourceExamId,
        checksumHash,
        sourceUrl || null
      ]);

      const examId = examResult.insertId;
      const examQuestionLinks = [];

      const insertQuestionSql = `
        INSERT INTO questions (
          exercise_id,
          question_text,
          question_type,
          toeic_part,
          correct_answer,
          explanation_vi,
          is_ai_generated,
          cefr_level,
          topic,
          ai_review_status
        ) VALUES (NULL, ?, 'multiple_choice', ?, ?, ?, 0, ?, ?, 'approved')
      `;

      for (let index = 0; index < questions.length; index++) {
        const q = questions[index];
        const correctAnswer = String(q.correct_answer || '').trim().toUpperCase();

        const [qResult] = await connection.query(insertQuestionSql, [
          String(q.question_text || '').trim(),
          q.toeic_part || 'Part5',
          correctAnswer,
          q.explanation_vi ? String(q.explanation_vi).trim() : null,
          q.cefr_level || null,
          q.topic ? String(q.topic).trim() : null
        ]);

        const questionId = qResult.insertId;
        examQuestionLinks.push([examId, questionId, index + 1]);

        const optionEntries = Array.isArray(q.options)
          ? q.options.map((opt) => [
              String(opt.option_label || opt.label || '').trim().toUpperCase(),
              String(opt.option_text || opt.text || '').trim()
            ])
          : Object.entries(q.options || {}).map(([label, text]) => [
              String(label).trim().toUpperCase(),
              String(text || '').trim()
            ]);

        if (optionEntries.length > 0) {
          const optionValues = optionEntries.map(([label, text]) => [
            questionId,
            label,
            text,
            label === correctAnswer ? 1 : 0
          ]);

          await connection.query(
            'INSERT INTO question_options (question_id, option_label, option_text, is_correct) VALUES ?',
            [optionValues]
          );
        }
      }

      if (examQuestionLinks.length > 0) {
        await connection.query(
          'INSERT INTO exam_questions (exam_id, question_id, order_index) VALUES ?',
          [examQuestionLinks]
        );
      }

      await connection.commit();
      return {
        examId,
        totalQuestions: questions.length
      };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Ghi log kết quả kiểm tra & đồng bộ đề thi vào bảng exam_sync_logs.
   * @param {Object} logData
   * @returns {Promise<number>}
   */
  async createSyncLog(logData) {
    const {
      source_name: sourceName,
      status,
      new_exams_count: newExamsCount = 0,
      latest_remote_id: latestRemoteId = null,
      error_message: errorMessage = null,
      execution_time_ms: executionTimeMs = 0
    } = logData;

    const sql = `
      INSERT INTO exam_sync_logs (
        source_name,
        status,
        new_exams_count,
        latest_remote_id,
        error_message,
        execution_time_ms
      ) VALUES (?, ?, ?, ?, ?, ?)
    `;

    const [result] = await pool.query(sql, [
      sourceName,
      status,
      Number(newExamsCount) || 0,
      latestRemoteId,
      errorMessage,
      Number(executionTimeMs) || 0
    ]);

    return result.insertId;
  },

  /**
   * Lấy lịch sử đồng bộ đề thi mới nhất để hiển thị cho Admin/Teacher.
   * @param {number} limit
   * @returns {Promise<Array>}
   */
  async getSyncLogs(limit = 20) {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
    const sql = `
      SELECT
        id,
        source_name,
        checked_at,
        status,
        new_exams_count,
        latest_remote_id,
        error_message,
        execution_time_ms
      FROM exam_sync_logs
      ORDER BY checked_at DESC, id DESC
      LIMIT ?
    `;

    const [rows] = await pool.query(sql, [safeLimit]);
    return rows;
  }
};

module.exports = examSyncModel;
