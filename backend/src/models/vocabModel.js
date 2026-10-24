const { pool } = require('../config/db');

/**
 * Model quản lý dữ liệu Từ vựng (vocabularies) và Trạng thái học từ (user_vocab_status)
 */
const vocabModel = {
  /**
   * Lấy danh sách từ vựng theo điều kiện lọc và phân trang
   */
  async findVocabularies({
    courseId,
    topicId,
    keyword,
    status,
    userId,
    page = 1,
    limit = 20
  }) {
    let baseSql = `
      FROM vocabularies v
      LEFT JOIN course_topics ct ON v.topic_id = ct.id
      LEFT JOIN courses c ON v.course_id = c.id
    `;

    const params = [];
    const countParams = [];

    if (userId) {
      baseSql += ` LEFT JOIN user_vocab_status uvs ON uvs.vocabulary_id = v.id AND uvs.user_id = ? `;
      params.push(userId);
      countParams.push(userId);
    }

    const whereClauses = [];

    if (courseId) {
      whereClauses.push('v.course_id = ?');
      params.push(Number(courseId));
      countParams.push(Number(courseId));
    }

    if (topicId) {
      whereClauses.push('v.topic_id = ?');
      params.push(Number(topicId));
      countParams.push(Number(topicId));
    }

    if (keyword && keyword.trim()) {
      const searchTerm = `%${keyword.trim()}%`;
      whereClauses.push('(v.word LIKE ? OR v.meaning_vi LIKE ?)');
      params.push(searchTerm, searchTerm);
      countParams.push(searchTerm, searchTerm);
    }

    if (userId && status) {
      if (status === 'mastered') {
        whereClauses.push("uvs.status = 'mastered'");
      } else if (status === 'need_review') {
        whereClauses.push("(uvs.status = 'need_review' OR uvs.status IS NULL)");
      }
    }

    const whereSql = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(' AND ')}` : '';

    // Đếm tổng số bản ghi
    const countSql = `SELECT COUNT(v.id) AS total ${baseSql} ${whereSql}`;
    const [countRows] = await pool.query(countSql, countParams);
    const totalCount = countRows[0]?.total || 0;

    // Lấy dữ liệu với phân trang
    const offset = (Number(page) - 1) * Number(limit);
    const selectSql = `
      SELECT 
        v.id,
        v.course_id,
        v.topic_id,
        v.word,
        v.part_of_speech,
        v.ipa,
        v.meaning_vi,
        v.example_en,
        v.example_vi,
        v.audio_url,
        v.image_url,
        v.created_at,
        v.updated_at,
        ct.title AS topic_title,
        c.title AS course_title
        ${userId ? ", COALESCE(uvs.status, 'need_review') AS user_status, uvs.last_reviewed_at" : ''}
      ${baseSql}
      ${whereSql}
      ORDER BY v.id ASC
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
   * Lấy chi tiết 1 từ vựng theo ID
   */
  async findVocabById(id, userId = null) {
    let sql = `
      SELECT 
        v.id,
        v.course_id,
        v.topic_id,
        v.word,
        v.part_of_speech,
        v.ipa,
        v.meaning_vi,
        v.example_en,
        v.example_vi,
        v.audio_url,
        v.image_url,
        v.created_at,
        v.updated_at,
        ct.title AS topic_title,
        c.title AS course_title
        ${userId ? ", COALESCE(uvs.status, 'need_review') AS user_status, uvs.last_reviewed_at" : ''}
      FROM vocabularies v
      LEFT JOIN course_topics ct ON v.topic_id = ct.id
      LEFT JOIN courses c ON v.course_id = c.id
    `;

    const params = [];
    if (userId) {
      sql += ` LEFT JOIN user_vocab_status uvs ON uvs.vocabulary_id = v.id AND uvs.user_id = ? `;
      params.push(userId);
    }

    sql += ' WHERE v.id = ?';
    params.push(Number(id));

    const [rows] = await pool.query(sql, params);
    return rows[0] || null;
  },

  /**
   * Thêm mới 1 từ vựng (WBS 5.3)
   */
  async createVocab(vocabData) {
    const {
      courseId,
      topicId,
      word,
      partOfSpeech,
      ipa,
      meaningVi,
      exampleEn,
      exampleVi,
      audioUrl,
      imageUrl
    } = vocabData;

    const sql = `
      INSERT INTO vocabularies (
        course_id,
        topic_id,
        word,
        part_of_speech,
        ipa,
        meaning_vi,
        example_en,
        example_vi,
        audio_url,
        image_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const [result] = await pool.query(sql, [
      courseId || null,
      topicId || null,
      word,
      partOfSpeech || null,
      ipa || null,
      meaningVi,
      exampleEn || null,
      exampleVi || null,
      audioUrl || null,
      imageUrl || null
    ]);

    return result.insertId;
  },

  /**
   * Import nhiều từ vựng từ Excel/CSV trong 1 Database Transaction (WBS 5.4)
   */
  async bulkInsertVocab(vocabList) {
    if (!vocabList || vocabList.length === 0) return 0;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const sql = `
        INSERT INTO vocabularies (
          course_id,
          topic_id,
          word,
          part_of_speech,
          ipa,
          meaning_vi,
          example_en,
          example_vi,
          audio_url,
          image_url
        ) VALUES ?
      `;

      const values = vocabList.map((item) => [
        item.courseId || null,
        item.topicId || null,
        item.word,
        item.partOfSpeech || null,
        item.ipa || null,
        item.meaningVi,
        item.exampleEn || null,
        item.exampleVi || null,
        item.audioUrl || null,
        item.imageUrl || null
      ]);

      const [result] = await connection.query(sql, [values]);
      await connection.commit();
      return result.affectedRows;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Cập nhật 1 từ vựng (WBS 5.5)
   */
  async updateVocab(id, vocabData) {
    const {
      courseId,
      topicId,
      word,
      partOfSpeech,
      ipa,
      meaningVi,
      exampleEn,
      exampleVi,
      audioUrl,
      imageUrl
    } = vocabData;

    const sql = `
      UPDATE vocabularies
      SET
        course_id = COALESCE(?, course_id),
        topic_id = COALESCE(?, topic_id),
        word = COALESCE(?, word),
        part_of_speech = COALESCE(?, part_of_speech),
        ipa = COALESCE(?, ipa),
        meaning_vi = COALESCE(?, meaning_vi),
        example_en = COALESCE(?, example_en),
        example_vi = COALESCE(?, example_vi),
        audio_url = COALESCE(?, audio_url),
        image_url = COALESCE(?, image_url)
      WHERE id = ?
    `;

    const [result] = await pool.query(sql, [
      courseId !== undefined ? courseId : null,
      topicId !== undefined ? topicId : null,
      word !== undefined ? word : null,
      partOfSpeech !== undefined ? partOfSpeech : null,
      ipa !== undefined ? ipa : null,
      meaningVi !== undefined ? meaningVi : null,
      exampleEn !== undefined ? exampleEn : null,
      exampleVi !== undefined ? exampleVi : null,
      audioUrl !== undefined ? audioUrl : null,
      imageUrl !== undefined ? imageUrl : null,
      Number(id)
    ]);

    return result.affectedRows > 0;
  },

  /**
   * Xóa 1 từ vựng theo ID (WBS 5.6)
   */
  async deleteVocab(id) {
    const sql = 'DELETE FROM vocabularies WHERE id = ?';
    const [result] = await pool.query(sql, [Number(id)]);
    return result.affectedRows > 0;
  },

  /**
   * Xóa nhiều từ vựng bằng Transaction (WBS 5.7)
   */
  async bulkDeleteVocab(ids) {
    if (!ids || ids.length === 0) return 0;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const placeholders = ids.map(() => '?').join(',');
      const sql = `DELETE FROM vocabularies WHERE id IN (${placeholders})`;
      const [result] = await connection.query(sql, ids);

      await connection.commit();
      return result.affectedRows;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  /**
   * Đánh dấu trạng thái ghi nhớ từ vựng của học viên (WBS 5.9)
   */
  async upsertUserVocabStatus(userId, vocabularyId, status) {
    const sql = `
      INSERT INTO user_vocab_status (user_id, vocabulary_id, status)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE
        status = VALUES(status),
        last_reviewed_at = CURRENT_TIMESTAMP
    `;
    const [result] = await pool.query(sql, [Number(userId), Number(vocabularyId), status]);
    return result.affectedRows > 0;
  },

  /**
   * Tìm kiếm trạng thái từ vựng của học viên
   */
  async findUserVocabStatus(userId, vocabularyId) {
    const sql = 'SELECT * FROM user_vocab_status WHERE user_id = ? AND vocabulary_id = ?';
    const [rows] = await pool.query(sql, [Number(userId), Number(vocabularyId)]);
    return rows[0] || null;
  }
};

module.exports = vocabModel;
