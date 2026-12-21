const { pool } = require('../config/db');

/**
 * Lấy danh sách khóa học kèm tìm kiếm, lọc theo trình độ và phân trang
 * @param {Object} params
 * @param {string} [params.keyword] - Từ khóa tìm kiếm trong tiêu đề hoặc mô tả
 * @param {string} [params.level] - Trình độ (A1, A2, B1, B2, C1, C2, TOEIC, IELTS)
 * @param {number} [params.page=1] - Số trang
 * @param {number} [params.limit=10] - Số bản ghi trên 1 trang
 * @param {boolean} [params.isPublishedOnly=false] - Chỉ lấy khóa học đã xuất bản
 * @returns {Promise<Object>} Danh sách khóa học và thông tin phân trang
 */
const findAll = async ({
  keyword = '',
  level = '',
  page = 1,
  limit = 10,
  isPublishedOnly = false,
  teacherId = null
} = {}) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, parseInt(limit, 10) || 10);
  const offset = (pageNum - 1) * limitNum;

  const conditions = [];
  const params = [];

  if (isPublishedOnly) {
    conditions.push('courses.is_published = TRUE');
  }

  if (keyword && keyword.trim().length > 0) {
    conditions.push('(courses.title LIKE ? OR courses.description LIKE ?)');
    const searchTerm = `%${keyword.trim()}%`;
    params.push(searchTerm, searchTerm);
  }

  if (level && level.trim().length > 0) {
    conditions.push('courses.level = ?');
    params.push(level.trim());
  }

  // Chỉ khóa học giáo viên này phụ trách (tự tạo hoặc được phân công)
  if (teacherId) {
    conditions.push('EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = courses.id AND ct.teacher_id = ?)');
    params.push(Number(teacherId));
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // 1. Đếm tổng số bản ghi thỏa điều kiện
  const countQuery = `SELECT COUNT(*) as total FROM courses ${whereClause}`;
  const [countResult] = await pool.execute(countQuery, params);
  const total = countResult[0].total;

  // 2. Lấy danh sách khóa học kèm số lượng bài học
  const selectQuery = `
    SELECT 
      courses.id, courses.title, courses.description, courses.level, courses.thumbnail_url,
      courses.is_published, courses.created_at, courses.updated_at,
      COUNT(DISTINCT l.id) AS total_lessons
    FROM courses
    LEFT JOIN lessons l ON l.course_id = courses.id
    ${whereClause}
    GROUP BY courses.id
    ORDER BY courses.created_at DESC
    LIMIT ${limitNum} OFFSET ${offset}
  `;
  const [courses] = await pool.execute(selectQuery, params);

  return {
    courses,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1
    }
  };
};

/**
 * Tìm khóa học theo ID
 * @param {number} id
 * @returns {Promise<Object|null>}
 */
const findById = async (id) => {
  const query = `
    SELECT id, title, description, level, thumbnail_url, is_published, created_at, updated_at
    FROM courses
    WHERE id = ?
    LIMIT 1
  `;
  const [rows] = await pool.execute(query, [id]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Lấy chi tiết khóa học kèm danh sách chủ đề (topics) và bài giảng (lessons)
 * @param {number} courseId
 * @returns {Promise<Object|null>}
 */
const findCourseWithDetails = async (courseId) => {
  const course = await findById(courseId);
  if (!course) return null;

  // 1. Lấy danh sách chủ đề (topics)
  const topicsQuery = `
    SELECT id, course_id, title, order_index
    FROM course_topics
    WHERE course_id = ?
    ORDER BY order_index ASC
  `;
  const [topics] = await pool.execute(topicsQuery, [courseId]);

  // 2. Lấy danh sách bài giảng (lessons)
  const lessonsQuery = `
    SELECT id, course_id, topic_id, title, content_html, video_url, audio_url, attachment_url, transcript, duration_seconds, order_index
    FROM lessons
    WHERE course_id = ?
    ORDER BY topic_id ASC, order_index ASC
  `;
  const [lessons] = await pool.execute(lessonsQuery, [courseId]);

  // 3. Gom nhóm bài giảng theo chủ đề
  const topicMap = new Map();
  topics.forEach((t) => {
    topicMap.set(t.id, { ...t, lessons: [] });
  });

  const uncategorizedLessons = [];

  lessons.forEach((lesson) => {
    if (lesson.topic_id && topicMap.has(lesson.topic_id)) {
      topicMap.get(lesson.topic_id).lessons.push(lesson);
    } else {
      uncategorizedLessons.push(lesson);
    }
  });

  const structuredTopics = Array.from(topicMap.values());
  if (uncategorizedLessons.length > 0) {
    structuredTopics.push({
      id: null,
      course_id: courseId,
      title: 'Bài học chung / Chưa phân mục',
      order_index: 999,
      lessons: uncategorizedLessons
    });
  }

  return {
    ...course,
    total_lessons: lessons.length,
    topics: structuredTopics
  };
};

/**
 * Thêm một khóa học mới
 * @param {Object} courseData
 * @returns {Promise<Object>}
 */
const create = async ({ title, description, level = 'A1', thumbnailUrl = null, isPublished = true }) => {
  const query = `
    INSERT INTO courses (title, description, level, thumbnail_url, is_published)
    VALUES (?, ?, ?, ?, ?)
  `;
  const [result] = await pool.execute(query, [
    title,
    description || null,
    level,
    thumbnailUrl,
    isPublished ? 1 : 0
  ]);

  return {
    id: result.insertId,
    title,
    description,
    level,
    thumbnail_url: thumbnailUrl,
    is_published: !!isPublished
  };
};

/**
 * Cập nhật thông tin một khóa học
 * @param {number} id
 * @param {Object} updateData
 * @returns {Promise<Object>}
 */
const update = async (id, updateData) => {
  const fields = [];
  const params = [];

  if (updateData.title !== undefined) {
    fields.push('title = ?');
    params.push(updateData.title);
  }
  if (updateData.description !== undefined) {
    fields.push('description = ?');
    params.push(updateData.description);
  }
  if (updateData.level !== undefined) {
    fields.push('level = ?');
    params.push(updateData.level);
  }
  if (updateData.thumbnailUrl !== undefined) {
    fields.push('thumbnail_url = ?');
    params.push(updateData.thumbnailUrl);
  }
  if (updateData.isPublished !== undefined) {
    fields.push('is_published = ?');
    params.push(updateData.isPublished ? 1 : 0);
  }

  if (fields.length === 0) {
    return findById(id);
  }

  params.push(id);
  const query = `UPDATE courses SET ${fields.join(', ')} WHERE id = ?`;
  await pool.execute(query, params);

  return findById(id);
};

/**
 * Xóa một khóa học theo ID
 * @param {number} id
 * @returns {Promise<boolean>}
 */
const deleteById = async (id) => {
  const [result] = await pool.execute('DELETE FROM courses WHERE id = ?', [id]);
  return result.affectedRows > 0;
};

/**
 * Xóa nhiều khóa học theo danh sách ID (dùng Transaction an toàn)
 * @param {Array<number>} ids
 * @returns {Promise<number>} Số lượng bản ghi đã xóa
 */
const bulkDelete = async (ids) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    return 0;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const placeholders = ids.map(() => '?').join(',');
    const query = `DELETE FROM courses WHERE id IN (${placeholders})`;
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

/**
 * Kiểm tra trạng thái ghi danh của học viên trong khóa học
 * @param {number} userId
 * @param {number} courseId
 * @returns {Promise<Object|null>}
 */
const findEnrollment = async (userId, courseId) => {
  const query = `
    SELECT id, user_id, course_id, progress_percentage, enrolled_at
    FROM enrollments
    WHERE user_id = ? AND course_id = ?
    LIMIT 1
  `;
  const [rows] = await pool.execute(query, [userId, courseId]);
  return rows.length > 0 ? rows[0] : null;
};

/**
 * Ghi danh học viên vào khóa học
 * @param {number} userId
 * @param {number} courseId
 * @returns {Promise<Object>}
 */
const enrollCourse = async (userId, courseId) => {
  const query = `
    INSERT INTO enrollments (user_id, course_id, progress_percentage)
    VALUES (?, ?, 0.00)
  `;
  const [result] = await pool.execute(query, [userId, courseId]);

  return {
    id: result.insertId,
    user_id: userId,
    course_id: courseId,
    progress_percentage: 0.0,
    enrolled_at: new Date()
  };
};

/**
 * Lấy danh sách khóa học mà người dùng đã ghi danh
 * @param {number} userId
 * @returns {Promise<Array<Object>>}
 */
const findUserEnrollments = async (userId) => {
  const query = `
    SELECT 
      e.id AS enrollment_id,
      e.progress_percentage,
      e.enrolled_at,
      c.id AS course_id,
      c.title,
      c.description,
      c.level,
      c.thumbnail_url,
      c.is_published,
      COUNT(DISTINCT l.id) AS total_lessons
    FROM enrollments e
    JOIN courses c ON e.course_id = c.id
    LEFT JOIN lessons l ON l.course_id = c.id
    WHERE e.user_id = ?
    GROUP BY e.id, c.id
    ORDER BY e.enrolled_at DESC
  `;
  const [rows] = await pool.execute(query, [userId]);
  return rows;
};

module.exports = {
  findAll,
  findById,
  findCourseWithDetails,
  create,
  update,
  deleteById,
  bulkDelete,
  findEnrollment,
  enrollCourse,
  findUserEnrollments
};
