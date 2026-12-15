const { pool } = require('../config/db');

/**
 * Model thao tác CSDL cho chức năng Thu thập & Đồng bộ đề thi (docs/plans/exam-crawler-study4.md).
 * Đề đồng bộ vào ở trạng thái NHÁP: exams.is_published = 0, questions.ai_review_status = 'pending',
 * questions.origin = 'crawler'. Xuất bản qua publishSyncedExam().
 */

const hasSharedContent = (group) =>
  Boolean(group.passage_html || group.audio_url || group.transcript || group.translation_vi) ||
  (Array.isArray(group.image_urls) && group.image_urls.length > 0) ||
  group.questions.length > 1;

const SYNCED_EXAM_FIELDS = `
  e.id,
  e.title,
  e.description,
  e.exam_type,
  e.duration_minutes,
  e.total_questions,
  e.is_published,
  e.source_exam_id,
  e.source_url,
  e.audio_url,
  e.checksum_hash,
  e.source_remote_checksum,
  e.source_checksum_changed_at,
  e.created_at,
  e.updated_at
`;

const examSyncModel = {
  /**
   * Tìm các đề đã có theo source_exam_id.
   * @param {string[]} sourceIds
   */
  async findExistingSourceIds(sourceIds) {
    if (!Array.isArray(sourceIds) || sourceIds.length === 0) return [];

    const placeholders = sourceIds.map(() => '?').join(',');
    const [rows] = await pool.query(
      `SELECT id, source_exam_id, checksum_hash, source_remote_checksum, is_published
       FROM exams WHERE source_exam_id IN (${placeholders})`,
      sourceIds
    );
    return rows;
  },

  /**
   * Lưu 1 đề đã kiểm định (exam đã chuẩn hóa bởi examFeedValidator) trong 1 Transaction:
   * exams -> question_groups -> questions -> question_options -> exam_questions.
   * Ném lỗi ER_DUP_ENTRY nếu source_exam_id đã tồn tại (lượt nhập song song).
   *
   * @param {Object} exam
   * @param {string} checksumHash
   * @returns {Promise<{ examId: number, totalQuestions: number, totalGroups: number }>}
   */
  async saveSyncedExam(exam, checksumHash) {
    const totalQuestions = exam.groups.reduce((sum, g) => sum + g.questions.length, 0);
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [examResult] = await connection.query(
        `INSERT INTO exams (
          course_id, title, description, exam_type, duration_minutes, total_questions,
          passing_score, is_published, source_exam_id, checksum_hash, source_url, audio_url, is_auto_synced
        ) VALUES (NULL, ?, ?, ?, ?, ?, 50.00, 0, ?, ?, ?, ?, 1)`,
        [
          exam.title,
          exam.description,
          exam.exam_type,
          exam.duration_minutes,
          totalQuestions,
          exam.source_exam_id,
          checksumHash,
          exam.source_url,
          exam.audio_url
        ]
      );
      const examId = examResult.insertId;

      const examQuestionLinks = [];
      let orderIndex = 0;
      let totalGroups = 0;

      for (const group of exam.groups) {
        let groupId = null;

        if (hasSharedContent(group)) {
          const [groupResult] = await connection.query(
            `INSERT INTO question_groups (toeic_part, passage_html, audio_url, image_urls, transcript, translation_vi, source_ref)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              group.toeic_part,
              group.passage_html,
              group.audio_url,
              group.image_urls.length > 0 ? JSON.stringify(group.image_urls) : null,
              group.transcript,
              group.translation_vi,
              group.ref
            ]
          );
          groupId = groupResult.insertId;
          totalGroups += 1;
        }

        for (const q of group.questions) {
          const [qResult] = await connection.query(
            `INSERT INTO questions (
              exercise_id, question_text, question_type, toeic_part, audio_url, image_url,
              correct_answer, explanation_vi, is_ai_generated, cefr_level, topic,
              ai_review_status, group_id, question_number, transcript, origin
            ) VALUES (NULL, ?, 'multiple_choice', ?, ?, ?, ?, ?, 0, ?, ?, 'pending', ?, ?, ?, 'crawler')`,
            [
              q.question_text || '',
              q.toeic_part,
              q.audio_url,
              q.image_url,
              q.correct_answer,
              q.explanation_vi,
              q.cefr_level,
              q.topic,
              groupId,
              q.question_number,
              q.transcript
            ]
          );
          const questionId = qResult.insertId;

          const optionValues = Object.entries(q.options).map(([label, text]) => [
            questionId,
            label,
            text,
            label === q.correct_answer ? 1 : 0
          ]);
          await connection.query(
            'INSERT INTO question_options (question_id, option_label, option_text, is_correct) VALUES ?',
            [optionValues]
          );

          orderIndex += 1;
          examQuestionLinks.push([examId, questionId, orderIndex]);
        }
      }

      if (examQuestionLinks.length > 0) {
        await connection.query(
          'INSERT INTO exam_questions (exam_id, question_id, order_index) VALUES ?',
          [examQuestionLinks]
        );
      }

      await connection.commit();
      return { examId, totalQuestions, totalGroups };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Đánh dấu đề có nội dung nguồn thay đổi (CHANGED) để Admin/Teacher xử lý.
   * Chỉ cập nhật thời điểm khi checksum mới khác lần đánh dấu trước.
   */
  async markSourceChanged(examId, newChecksum) {
    await pool.query(
      `UPDATE exams
       SET source_checksum_changed_at = IF(source_remote_checksum <=> ?, source_checksum_changed_at, NOW()),
           source_remote_checksum = ?
       WHERE id = ?`,
      [newChecksum, newChecksum, Number(examId)]
    );
  },

  /**
   * Danh sách đề đồng bộ theo bộ lọc: draft | published | changed | all.
   */
  async listSyncedExams({ status = 'all', limit = 20, offset = 0 } = {}) {
    const where = ['e.is_auto_synced = 1'];
    if (status === 'draft') where.push('e.is_published = 0');
    if (status === 'published') where.push('e.is_published = 1');
    if (status === 'changed') where.push('e.source_checksum_changed_at IS NOT NULL');
    const whereSql = `WHERE ${where.join(' AND ')}`;

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM exams e ${whereSql}`);

    const [rows] = await pool.query(
      `SELECT ${SYNCED_EXAM_FIELDS},
        (SELECT JSON_OBJECTAGG(t.toeic_part, t.cnt) FROM (
           SELECT q.toeic_part, COUNT(*) AS cnt
           FROM exam_questions eq JOIN questions q ON q.id = eq.question_id
           WHERE eq.exam_id = e.id GROUP BY q.toeic_part
         ) t) AS part_counts
       FROM exams e
       ${whereSql}
       ORDER BY e.created_at DESC, e.id DESC
       LIMIT ? OFFSET ?`,
      [Number(limit), Number(offset)]
    );

    return {
      items: rows.map((r) => ({
        ...r,
        part_counts: typeof r.part_counts === 'string' ? JSON.parse(r.part_counts) : r.part_counts || {}
      })),
      totalCount: Number(total) || 0
    };
  },

  /**
   * Chi tiết 1 đề đồng bộ để xem trước: đề + các nhóm + câu hỏi (kèm đáp án) theo thứ tự.
   */
  async findSyncedExamDetail(examId) {
    const [examRows] = await pool.query(
      `SELECT ${SYNCED_EXAM_FIELDS} FROM exams e WHERE e.id = ? AND e.is_auto_synced = 1`,
      [Number(examId)]
    );
    if (examRows.length === 0) return null;

    const [questions] = await pool.query(
      `SELECT q.id, q.question_number, q.toeic_part, q.question_text, q.audio_url, q.image_url,
              q.correct_answer, q.explanation_vi, q.topic, q.transcript, q.group_id, eq.order_index
       FROM exam_questions eq JOIN questions q ON q.id = eq.question_id
       WHERE eq.exam_id = ?
       ORDER BY eq.order_index ASC`,
      [Number(examId)]
    );

    const questionIds = questions.map((q) => q.id);
    const groupIds = [...new Set(questions.map((q) => q.group_id).filter(Boolean))];

    const [options] = questionIds.length
      ? await pool.query(
          `SELECT question_id, option_label, option_text, is_correct FROM question_options
           WHERE question_id IN (?) ORDER BY question_id, option_label`,
          [questionIds]
        )
      : [[]];

    const [groups] = groupIds.length
      ? await pool.query(
          `SELECT id, toeic_part, passage_html, audio_url, image_urls, transcript, translation_vi, source_ref
           FROM question_groups WHERE id IN (?)`,
          [groupIds]
        )
      : [[]];

    const optionsMap = {};
    for (const opt of options) {
      (optionsMap[opt.question_id] ||= []).push(opt);
    }
    const groupMap = Object.fromEntries(
      groups.map((g) => [
        g.id,
        { ...g, image_urls: typeof g.image_urls === 'string' ? JSON.parse(g.image_urls) : g.image_urls || [] }
      ])
    );

    return {
      ...examRows[0],
      questions: questions.map((q) => ({
        ...q,
        options: optionsMap[q.id] || [],
        group: q.group_id ? groupMap[q.group_id] || null : null
      }))
    };
  },

  /**
   * Xuất bản đề đồng bộ: exams.is_published = 1 và duyệt các câu crawler của đề.
   * @returns {Promise<boolean>} false nếu không tìm thấy đề đồng bộ
   */
  async publishSyncedExam(examId) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.query(
        'UPDATE exams SET is_published = 1 WHERE id = ? AND is_auto_synced = 1',
        [Number(examId)]
      );
      if (result.affectedRows === 0) {
        await connection.rollback();
        return false;
      }
      await connection.query(
        `UPDATE questions q JOIN exam_questions eq ON eq.question_id = q.id
         SET q.ai_review_status = 'approved'
         WHERE eq.exam_id = ? AND q.origin = 'crawler'`,
        [Number(examId)]
      );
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
   * Gỡ xuất bản: ẩn đề với học viên. Câu hỏi về lại 'pending' nếu không còn thuộc đề đã xuất bản nào khác.
   */
  async unpublishSyncedExam(examId) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.query(
        'UPDATE exams SET is_published = 0 WHERE id = ? AND is_auto_synced = 1',
        [Number(examId)]
      );
      if (result.affectedRows === 0) {
        await connection.rollback();
        return false;
      }
      await connection.query(
        `UPDATE questions q JOIN exam_questions eq ON eq.question_id = q.id
         SET q.ai_review_status = 'pending'
         WHERE eq.exam_id = ? AND q.origin = 'crawler'
           AND NOT EXISTS (
             SELECT 1 FROM exam_questions eq2 JOIN exams e2 ON e2.id = eq2.exam_id
             WHERE eq2.question_id = q.id AND eq2.exam_id <> ? AND e2.is_published = 1
           )`,
        [Number(examId), Number(examId)]
      );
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
   * Bỏ đánh dấu CHANGED (Admin/Teacher đã xem và quyết định giữ bản hiện tại).
   */
  async dismissSourceChange(examId) {
    const [result] = await pool.query(
      `UPDATE exams SET source_checksum_changed_at = NULL, source_remote_checksum = NULL
       WHERE id = ? AND is_auto_synced = 1`,
      [Number(examId)]
    );
    return result.affectedRows > 0;
  },

  /**
   * Xóa đề đồng bộ CHƯA xuất bản cùng câu hỏi/nhóm chỉ thuộc riêng đề đó.
   * @returns {Promise<'deleted'|'not_found'|'published'>}
   */
  async deleteSyncedExam(examId) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [rows] = await connection.query(
        'SELECT id, is_published FROM exams WHERE id = ? AND is_auto_synced = 1 FOR UPDATE',
        [Number(examId)]
      );
      if (rows.length === 0) {
        await connection.rollback();
        return 'not_found';
      }
      if (rows[0].is_published) {
        await connection.rollback();
        return 'published';
      }

      const [questionRows] = await connection.query(
        `SELECT q.id, q.group_id FROM exam_questions eq JOIN questions q ON q.id = eq.question_id
         WHERE eq.exam_id = ? AND q.origin = 'crawler'`,
        [Number(examId)]
      );

      await connection.query('DELETE FROM exams WHERE id = ?', [Number(examId)]);

      const questionIds = questionRows.map((r) => r.id);
      const groupIds = [...new Set(questionRows.map((r) => r.group_id).filter(Boolean))];

      if (questionIds.length > 0) {
        await connection.query(
          `DELETE FROM questions WHERE id IN (?)
           AND NOT EXISTS (SELECT 1 FROM exam_questions eq WHERE eq.question_id = questions.id)`,
          [questionIds]
        );
      }
      if (groupIds.length > 0) {
        await connection.query(
          `DELETE FROM question_groups WHERE id IN (?)
           AND NOT EXISTS (SELECT 1 FROM questions q WHERE q.group_id = question_groups.id)`,
          [groupIds]
        );
      }

      await connection.commit();
      return 'deleted';
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Ghi log 1 lượt đồng bộ.
   */
  async createSyncLog(logData) {
    const {
      source_name: sourceName,
      status,
      new_exams_count: newExamsCount = 0,
      latest_remote_id: latestRemoteId = null,
      error_message: errorMessage = null,
      execution_time_ms: executionTimeMs = 0,
      trigger_type: triggerType = 'feed',
      triggered_by: triggeredBy = null,
      failed_items_count: failedItemsCount = 0,
      details = null
    } = logData;

    const [result] = await pool.query(
      `INSERT INTO exam_sync_logs (
        source_name, status, new_exams_count, latest_remote_id, error_message, execution_time_ms,
        trigger_type, triggered_by, failed_items_count, details
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(sourceName || 'unknown').slice(0, 100),
        status,
        Number(newExamsCount) || 0,
        latestRemoteId ? String(latestRemoteId).slice(0, 100) : null,
        errorMessage,
        Number(executionTimeMs) || 0,
        triggerType,
        triggeredBy,
        Number(failedItemsCount) || 0,
        details ? JSON.stringify(details) : null
      ]
    );

    return result.insertId;
  },

  /**
   * Lịch sử đồng bộ mới nhất.
   */
  async getSyncLogs(limit = 20) {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
    const [rows] = await pool.query(
      `SELECT l.id, l.source_name, l.checked_at, l.status, l.new_exams_count, l.latest_remote_id,
              l.error_message, l.execution_time_ms, l.trigger_type, l.failed_items_count, l.details,
              l.triggered_by, u.username AS triggered_by_name
       FROM exam_sync_logs l
       LEFT JOIN users u ON u.id = l.triggered_by
       ORDER BY l.checked_at DESC, l.id DESC
       LIMIT ?`,
      [safeLimit]
    );

    return rows.map((r) => ({
      ...r,
      details: typeof r.details === 'string' ? JSON.parse(r.details) : r.details
    }));
  }
};

module.exports = examSyncModel;
