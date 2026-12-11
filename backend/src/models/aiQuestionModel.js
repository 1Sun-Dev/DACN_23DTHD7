const { pool } = require('../config/db');

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

/**
 * Chuẩn hóa options từ object {A,B,C,D} hoặc mảng [{option_label, option_text}].
 */
const normalizeOptionEntries = (optionsInput, correctAnswer) => {
  const upperCorrect = String(correctAnswer || '').trim().toUpperCase();

  if (Array.isArray(optionsInput)) {
    return optionsInput.map((opt) => {
      const label = String(opt.option_label || opt.label || '').trim().toUpperCase();
      const text = String(opt.option_text || opt.text || '').trim();
      return [label, text, label === upperCorrect ? 1 : 0];
    });
  }

  if (optionsInput && typeof optionsInput === 'object') {
    return OPTION_KEYS.filter((k) => optionsInput[k] !== undefined).map((label) => [
      label,
      String(optionsInput[label]).trim(),
      label === upperCorrect ? 1 : 0
    ]);
  }

  return [];
};

const aiQuestionModel = {
  /**
   * Lưu câu hỏi AI mới sinh vào bảng questions (ai_review_status = 'pending')
   * và 4 phương án vào question_options trong Transaction.
   */
  async savePendingAiQuestion(questionData, rawAiJson = null) {
    const {
      question_text: questionText,
      toeic_part: toeicPart = 'Part5',
      cefr_level: cefrLevel = 'B1',
      topic = null,
      correct_answer: correctAnswer,
      explanation_vi: explanationVi,
      options
    } = questionData;

    const normalizedCorrect = String(correctAnswer).trim().toUpperCase();
    const serializedRawJson =
      rawAiJson === null || rawAiJson === undefined
        ? JSON.stringify(questionData)
        : typeof rawAiJson === 'string'
          ? rawAiJson
          : JSON.stringify(rawAiJson);

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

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
          ai_review_status,
          raw_ai_json
        ) VALUES (NULL, ?, 'multiple_choice', ?, ?, ?, 1, ?, ?, 'pending', ?)
      `;

      const [res] = await connection.query(insertQuestionSql, [
        questionText.trim(),
        toeicPart,
        normalizedCorrect,
        explanationVi.trim(),
        cefrLevel,
        topic ? topic.trim() : null,
        serializedRawJson
      ]);

      const questionId = res.insertId;
      const optionEntries = normalizeOptionEntries(options, normalizedCorrect);

      if (optionEntries.length > 0) {
        const optionValues = optionEntries.map(([label, text, isCorrect]) => [
          questionId,
          label,
          text,
          isCorrect
        ]);

        await connection.query(
          'INSERT INTO question_options (question_id, option_label, option_text, is_correct) VALUES ?',
          [optionValues]
        );
      }

      const [createdOptions] = await connection.query(
        'SELECT id, question_id, option_label, option_text, is_correct FROM question_options WHERE question_id = ? ORDER BY option_label ASC',
        [questionId]
      );

      await connection.commit();

      return {
        id: questionId,
        question_text: questionText.trim(),
        question_type: 'multiple_choice',
        toeic_part: toeicPart,
        cefr_level: cefrLevel,
        topic: topic ? topic.trim() : null,
        correct_answer: normalizedCorrect,
        explanation_vi: explanationVi.trim(),
        is_ai_generated: 1,
        ai_review_status: 'pending',
        options: createdOptions
      };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Lấy danh sách câu hỏi do AI sinh theo trạng thái duyệt (pending, approved, rejected).
   */
  async getAiQuestionsByStatus(status = 'pending', limit = 20, offset = 0) {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
    const safeOffset = Math.max(0, Number(offset) || 0);

    const whereClauses = ['q.is_ai_generated = 1'];
    const params = [];
    const countParams = [];

    if (status && status !== 'all') {
      whereClauses.push('q.ai_review_status = ?');
      params.push(status);
      countParams.push(status);
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    const [countRows] = await pool.query(
      `SELECT COUNT(q.id) AS total FROM questions q ${whereSql}`,
      countParams
    );
    const totalCount = countRows[0]?.total || 0;

    const sql = `
      SELECT
        q.id,
        q.question_text,
        q.question_type,
        q.toeic_part,
        q.cefr_level,
        q.topic,
        q.correct_answer,
        q.explanation_vi,
        q.is_ai_generated,
        q.ai_review_status,
        q.created_at,
        q.updated_at
      FROM questions q
      ${whereSql}
      ORDER BY q.created_at DESC, q.id DESC
      LIMIT ? OFFSET ?
    `;

    params.push(safeLimit, safeOffset);
    const [questions] = await pool.query(sql, params);

    if (questions.length === 0) {
      return { items: [], totalCount };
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

    const items = questions.map((q) => ({
      ...q,
      options: optionsMap[q.id] || []
    }));

    return { items, totalCount };
  },

  /**
   * Duyệt ('approved') hoặc từ chối ('rejected') câu hỏi AI, hỗ trợ chỉnh sửa nội dung trong cùng Transaction.
   */
  async reviewAiQuestion(questionId, { status, question_text, explanation_vi, correct_answer, options }) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [existingRows] = await connection.query(
        'SELECT id, correct_answer FROM questions WHERE id = ? AND is_ai_generated = 1',
        [Number(questionId)]
      );

      if (existingRows.length === 0) {
        await connection.rollback();
        return null;
      }

      const finalCorrectAnswer = correct_answer
        ? String(correct_answer).trim().toUpperCase()
        : existingRows[0].correct_answer;

      const updateQuestionSql = `
        UPDATE questions
        SET
          ai_review_status = ?,
          question_text = COALESCE(?, question_text),
          explanation_vi = COALESCE(?, explanation_vi),
          correct_answer = COALESCE(?, correct_answer)
        WHERE id = ?
      `;

      await connection.query(updateQuestionSql, [
        status,
        question_text !== undefined ? String(question_text).trim() : null,
        explanation_vi !== undefined ? String(explanation_vi).trim() : null,
        correct_answer !== undefined ? finalCorrectAnswer : null,
        Number(questionId)
      ]);

      if (options !== undefined && options !== null) {
        const optionEntries = normalizeOptionEntries(options, finalCorrectAnswer);
        if (optionEntries.length > 0) {
          await connection.query('DELETE FROM question_options WHERE question_id = ?', [
            Number(questionId)
          ]);

          const optionValues = optionEntries.map(([label, text, isCorrect]) => [
            Number(questionId),
            label,
            text,
            isCorrect
          ]);

          await connection.query(
            'INSERT INTO question_options (question_id, option_label, option_text, is_correct) VALUES ?',
            [optionValues]
          );
        }
      } else if (correct_answer !== undefined) {
        await connection.query(
          'UPDATE question_options SET is_correct = CASE WHEN option_label = ? THEN 1 ELSE 0 END WHERE question_id = ?',
          [finalCorrectAnswer, Number(questionId)]
        );
      }

      const [updatedRows] = await connection.query(
        `SELECT id, question_text, question_type, toeic_part, cefr_level, topic,
                correct_answer, explanation_vi, is_ai_generated, ai_review_status, created_at, updated_at
         FROM questions WHERE id = ?`,
        [Number(questionId)]
      );

      const [updatedOptions] = await connection.query(
        'SELECT id, question_id, option_label, option_text, is_correct FROM question_options WHERE question_id = ? ORDER BY option_label ASC',
        [Number(questionId)]
      );

      await connection.commit();

      return {
        ...updatedRows[0],
        options: updatedOptions
      };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }
};

module.exports = aiQuestionModel;
