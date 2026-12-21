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
    manageableBy,
    page = 1,
    limit = 20
  }) {
    let baseSql = `
      FROM vocabularies v
      LEFT JOIN course_topics ct ON v.topic_id = ct.id
      LEFT JOIN courses c ON v.course_id = c.id
      LEFT JOIN users cu ON cu.id = v.created_by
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

    // Chỉ từ giáo viên này được sửa: thuộc khóa mình phụ trách hoặc do mình thêm vào kho chung
    if (manageableBy) {
      whereClauses.push(
        '(v.course_id IN (SELECT course_id FROM course_teachers WHERE teacher_id = ?) OR (v.course_id IS NULL AND v.created_by = ?))'
      );
      params.push(Number(manageableBy), Number(manageableBy));
      countParams.push(Number(manageableBy), Number(manageableBy));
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
        v.created_by,
        COALESCE(cu.full_name, cu.username) AS created_by_name,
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
        v.created_by,
        COALESCE(cu.full_name, cu.username) AS created_by_name,
        v.created_at,
        v.updated_at,
        ct.title AS topic_title,
        c.title AS course_title
        ${userId ? ", COALESCE(uvs.status, 'need_review') AS user_status, uvs.last_reviewed_at" : ''}
      FROM vocabularies v
      LEFT JOIN course_topics ct ON v.topic_id = ct.id
      LEFT JOIN courses c ON v.course_id = c.id
      LEFT JOIN users cu ON cu.id = v.created_by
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
   * Thêm từ vựng, bỏ qua những từ đã có trong cùng phạm vi (cùng khóa học, hoặc kho chung khi courseId = null).
   * Khóa GET_LOCK theo phạm vi để 2 người import cùng lúc không tạo ra bản trùng.
   * @param {number|null} courseId phạm vi
   * @param {Array<Object>} vocabList đã chuẩn hóa, không trùng nhau trong danh sách
   * @returns {Promise<{ insertedCount: number, firstInsertId: number|null, skipped: Array<{ word: string, existingId: number }> }>}
   */
  async insertUniqueInScope(courseId, vocabList) {
    if (!vocabList || vocabList.length === 0) return { insertedCount: 0, firstInsertId: null, skipped: [] };

    const lockName = `vocab_scope_${courseId || 0}`;
    const connection = await pool.getConnection();
    let locked = false;
    try {
      const [[{ ok }]] = await connection.query('SELECT GET_LOCK(?, 10) AS ok', [lockName]);
      if (ok !== 1) {
        const err = new Error('Đang có người khác thêm từ vựng vào cùng khóa học, vui lòng thử lại sau ít giây');
        err.statusCode = 409;
        throw err;
      }
      locked = true;

      // So sánh theo collation utf8mb4_unicode_ci: không phân biệt hoa/thường
      const existing = new Map();
      const words = vocabList.map((v) => v.word);
      for (let i = 0; i < words.length; i += 500) {
        const [rows] = await connection.query(
          'SELECT id, word FROM vocabularies WHERE course_id <=> ? AND word IN (?)',
          [courseId || null, words.slice(i, i + 500)]
        );
        rows.forEach((r) => existing.set(r.word.trim().toLowerCase(), r.id));
      }

      const skipped = [];
      const fresh = [];
      vocabList.forEach((item) => {
        const id = existing.get(item.word.toLowerCase());
        if (id) skipped.push({ word: item.word, existingId: id });
        else fresh.push(item);
      });

      let insertedCount = 0;
      let firstInsertId = null;
      if (fresh.length > 0) {
        await connection.beginTransaction();
        try {
          const values = fresh.map((item) => [
            item.courseId || null,
            item.topicId || null,
            item.word,
            item.partOfSpeech || null,
            item.ipa || null,
            item.meaningVi,
            item.exampleEn || null,
            item.exampleVi || null,
            item.audioUrl || null,
            item.imageUrl || null,
            item.createdBy || null
          ]);
          const [result] = await connection.query(
            `INSERT INTO vocabularies (
               course_id, topic_id, word, part_of_speech, ipa, meaning_vi,
               example_en, example_vi, audio_url, image_url, created_by
             ) VALUES ?`,
            [values]
          );
          await connection.commit();
          insertedCount = result.affectedRows;
          firstInsertId = result.insertId;
        } catch (err) {
          await connection.rollback();
          throw err;
        }
      }

      return { insertedCount, firstInsertId, skipped };
    } finally {
      if (locked) await connection.query('SELECT RELEASE_LOCK(?)', [lockName]).catch(() => {});
      connection.release();
    }
  },

  /** Từ khác (khác id) cùng phạm vi đã có chữ này chưa */
  async findDuplicateInScope(courseId, word, excludeId = null) {
    const [rows] = await pool.query(
      'SELECT id, word FROM vocabularies WHERE course_id <=> ? AND word = ? AND id <> ? LIMIT 1',
      [courseId || null, word, Number(excludeId) || 0]
    );
    return rows[0] || null;
  },

  /** Thông tin tối thiểu để kiểm tra quyền khi xóa nhiều */
  async findOwnershipByIds(ids) {
    if (!ids.length) return [];
    const [rows] = await pool.query(
      'SELECT id, word, course_id, created_by FROM vocabularies WHERE id IN (?)',
      [ids.map(Number)]
    );
    return rows;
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
