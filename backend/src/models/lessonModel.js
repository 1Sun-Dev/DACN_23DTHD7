const { pool } = require('../config/db');

/**
 * Lấy danh sách bài giảng theo khóa học (WBS 4.2)
 * @param {number} courseId
 */
const findByCourseId = async (courseId) => {
  const query = `
    SELECT 
      l.id, l.course_id, l.topic_id, l.title, l.duration_seconds, l.order_index,
      l.video_url, l.audio_url, l.attachment_url, l.created_at, l.updated_at,
      t.title AS topic_title
    FROM lessons l
    LEFT JOIN course_topics t ON l.topic_id = t.id
    WHERE l.course_id = ?
    ORDER BY l.order_index ASC, l.id ASC
  `;
  const [rows] = await pool.execute(query, [courseId]);
  return rows;
};

/**
 * Lấy chi tiết 1 bài giảng kèm thông tin khóa học và chủ đề (WBS 4.3)
 * @param {number} id
 */
const findById = async (id) => {
  const query = `
    SELECT 
      l.id, l.course_id, l.topic_id, l.title, l.content_html, l.video_url,
      l.audio_url, l.attachment_url, l.transcript, l.duration_seconds, l.order_index,
      l.created_at, l.updated_at,
      c.title AS course_title, c.level AS course_level,
      t.title AS topic_title
    FROM lessons l
    JOIN courses c ON l.course_id = c.id
    LEFT JOIN course_topics t ON l.topic_id = t.id
    WHERE l.id = ?
    LIMIT 1
  `;
  const [rows] = await pool.execute(query, [id]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Thêm một bài giảng mới (WBS 4.4)
 */
const create = async ({
  courseId,
  topicId = null,
  title,
  contentHtml = null,
  videoUrl = null,
  audioUrl = null,
  attachmentUrl = null,
  transcript = null,
  durationSeconds = 0,
  orderIndex = 1
}) => {
  const query = `
    INSERT INTO lessons (
      course_id, topic_id, title, content_html, video_url, audio_url,
      attachment_url, transcript, duration_seconds, order_index
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const [result] = await pool.execute(query, [
    courseId,
    topicId || null,
    title,
    contentHtml || null,
    videoUrl || null,
    audioUrl || null,
    attachmentUrl || null,
    transcript || null,
    durationSeconds || 0,
    orderIndex || 1
  ]);

  return {
    id: result.insertId,
    course_id: courseId,
    topic_id: topicId,
    title,
    content_html: contentHtml,
    video_url: videoUrl,
    audio_url: audioUrl,
    attachment_url: attachmentUrl,
    transcript,
    duration_seconds: durationSeconds,
    order_index: orderIndex
  };
};

/**
 * Cập nhật thông tin bài giảng (WBS 4.5)
 */
const update = async (id, updateData) => {
  const fields = [];
  const params = [];

  const fieldKeys = [
    { key: 'courseId', col: 'course_id' },
    { key: 'topicId', col: 'topic_id' },
    { key: 'title', col: 'title' },
    { key: 'contentHtml', col: 'content_html' },
    { key: 'videoUrl', col: 'video_url' },
    { key: 'audioUrl', col: 'audio_url' },
    { key: 'attachmentUrl', col: 'attachment_url' },
    { key: 'transcript', col: 'transcript' },
    { key: 'durationSeconds', col: 'duration_seconds' },
    { key: 'orderIndex', col: 'order_index' }
  ];

  fieldKeys.forEach(({ key, col }) => {
    if (updateData[key] !== undefined) {
      fields.push(`${col} = ?`);
      params.push(updateData[key]);
    }
  });

  if (fields.length === 0) {
    return findById(id);
  }

  params.push(id);
  const query = `UPDATE lessons SET ${fields.join(', ')} WHERE id = ?`;
  await pool.execute(query, params);

  return findById(id);
};

/**
 * Xóa 1 bài giảng theo ID (WBS 4.6)
 */
const deleteById = async (id) => {
  const [result] = await pool.execute('DELETE FROM lessons WHERE id = ?', [id]);
  return result.affectedRows > 0;
};

/**
 * Xóa nhiều bài giảng theo danh sách ID (WBS 4.7)
 */
/** Các course_id (không trùng) của danh sách bài giảng */
const findCourseIdsByLessonIds = async (ids) => {
  if (!ids.length) return [];
  const [rows] = await pool.query('SELECT DISTINCT course_id FROM lessons WHERE id IN (?)', [ids]);
  return rows.map((r) => r.course_id);
};

/** course_id của 1 chủ đề, null nếu không có */
const findTopicCourseId = async (topicId) => {
  const [rows] = await pool.query('SELECT course_id FROM course_topics WHERE id = ? LIMIT 1', [Number(topicId)]);
  return rows.length ? rows[0].course_id : null;
};

const bulkDelete = async (ids) => {
  if (!Array.isArray(ids) || ids.length === 0) return 0;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const placeholders = ids.map(() => '?').join(',');
    const query = `DELETE FROM lessons WHERE id IN (${placeholders})`;
    const [result] = await connection.execute(query, ids);

    await connection.commit();
    return result.affectedRows;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

// =========================================================================
// CÁC HÀM XỬ LÝ GHI CHÚ BÀI HỌC (LESSON NOTES - WBS 4.9 -> 4.11)
// =========================================================================

/**
 * Lấy danh sách ghi chú của học viên trong một bài giảng
 */
const findNotesByLessonAndUser = async (lessonId, userId) => {
  const query = `
    SELECT id, user_id, lesson_id, video_timestamp_seconds, note_content, created_at, updated_at
    FROM lesson_notes
    WHERE lesson_id = ? AND user_id = ?
    ORDER BY video_timestamp_seconds ASC, created_at DESC
  `;
  const [rows] = await pool.execute(query, [lessonId, userId]);
  return rows;
};

/**
 * Tìm 1 ghi chú theo ID
 */
const findNoteById = async (noteId) => {
  const query = `
    SELECT id, user_id, lesson_id, video_timestamp_seconds, note_content, created_at, updated_at
    FROM lesson_notes
    WHERE id = ?
    LIMIT 1
  `;
  const [rows] = await pool.execute(query, [noteId]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Tạo một ghi chú mới (WBS 4.9)
 */
const createNote = async ({ userId, lessonId, videoTimestampSeconds = 0, noteContent }) => {
  const query = `
    INSERT INTO lesson_notes (user_id, lesson_id, video_timestamp_seconds, note_content)
    VALUES (?, ?, ?, ?)
  `;
  const [result] = await pool.execute(query, [
    userId,
    lessonId,
    Math.max(0, parseInt(videoTimestampSeconds, 10) || 0),
    noteContent.trim()
  ]);

  return {
    id: result.insertId,
    user_id: userId,
    lesson_id: lessonId,
    video_timestamp_seconds: Math.max(0, parseInt(videoTimestampSeconds, 10) || 0),
    note_content: noteContent.trim(),
    created_at: new Date()
  };
};

/**
 * Sửa 1 ghi chú (WBS 4.10)
 */
const updateNote = async (noteId, noteContent) => {
  const query = `
    UPDATE lesson_notes
    SET note_content = ?
    WHERE id = ?
  `;
  await pool.execute(query, [noteContent.trim(), noteId]);
  return findNoteById(noteId);
};

/**
 * Xóa 1 ghi chú (WBS 4.11)
 */
const deleteNote = async (noteId) => {
  const [result] = await pool.execute('DELETE FROM lesson_notes WHERE id = ?', [noteId]);
  return result.affectedRows > 0;
};

module.exports = {
  findByCourseId,
  findById,
  create,
  update,
  deleteById,
  bulkDelete,
  findCourseIdsByLessonIds,
  findTopicCourseId,
  findNotesByLessonAndUser,
  findNoteById,
  createNote,
  updateNote,
  deleteNote
};
