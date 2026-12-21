const { pool } = require('../config/db');

/**
 * Số liệu cho trang làm việc (dashboard) của Admin và Giáo viên.
 * Toàn bộ là số thật đếm từ DB – không có số mẫu khi DB trống.
 */

const one = async (sql, params = []) => {
  try {
    const [[row]] = await pool.query(sql, params);
    return Number(Object.values(row)[0]) || 0;
  } catch (err) {
    // Bảng/cột chưa có ở DB cũ (chưa chạy migration) -> coi như 0, không làm hỏng cả trang
    if (err.code === 'ER_NO_SUCH_TABLE' || err.code === 'ER_BAD_FIELD_ERROR') return 0;
    throw err;
  }
};

/** % thay đổi so với tháng trước; null nếu tháng trước = 0 (không so được) */
const trend = (current, previous) =>
  previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;

const THIS_MONTH = "DATE_FORMAT(CURRENT_DATE, '%Y-%m-01')";
const LAST_MONTH = `DATE_SUB(${THIS_MONTH}, INTERVAL 1 MONTH)`;

const monthly = async (table, column, where = '1=1') => {
  const [current, previous] = await Promise.all([
    one(`SELECT COUNT(*) FROM ${table} WHERE ${where} AND ${column} >= ${THIS_MONTH}`),
    one(`SELECT COUNT(*) FROM ${table} WHERE ${where} AND ${column} >= ${LAST_MONTH} AND ${column} < ${THIS_MONTH}`)
  ]);
  return { current, previous, trend: trend(current, previous) };
};

const adminDashboardService = {
  /**
   * @param {'Admin'|'Teacher'} role
   */
  async getDashboard(role) {
    const isAdmin = role === 'Admin';

    const [
      learnersTotal,
      learnersNew,
      coursesTotal,
      coursesPublished,
      attempts,
      submissionsPending,
      submissionsNew,
      aiPending,
      syncedDrafts,
      sourceChanged,
      lockedAccounts
    ] = await Promise.all([
      one("SELECT COUNT(*) FROM users WHERE role = 'Learner'"),
      monthly('users', 'created_at', "role = 'Learner'"),
      one('SELECT COUNT(*) FROM courses'),
      one('SELECT COUNT(*) FROM courses WHERE is_published = 1'),
      monthly('exam_attempts', 'started_at'),
      one("SELECT COUNT(*) FROM submissions WHERE status IN ('submitted', 'late')"),
      monthly('submissions', 'submitted_at'),
      one("SELECT COUNT(*) FROM questions WHERE is_ai_generated = 1 AND ai_review_status = 'pending'"),
      isAdmin ? one('SELECT COUNT(*) FROM exams WHERE is_auto_synced = 1 AND is_published = 0') : 0,
      isAdmin ? one('SELECT COUNT(*) FROM exams WHERE source_checksum_changed_at IS NOT NULL') : 0,
      isAdmin ? one('SELECT COUNT(*) FROM users WHERE is_active = 0') : 0
    ]);

    // 4 thẻ màu: thẻ đầu khác nhau giữa Admin (học viên) và Giáo viên (khóa học)
    const cards = [
      isAdmin
        ? { key: 'learners', label: 'Học viên', value: learnersTotal, delta: learnersNew.current, deltaLabel: 'mới tháng này', trend: learnersNew.trend, link: '/admin/users' }
        : { key: 'courses', label: 'Khóa học', value: coursesTotal, delta: coursesPublished, deltaLabel: 'đã xuất bản', trend: null, link: '/admin/courses' },
      { key: 'attempts', label: 'Lượt thi tháng này', value: attempts.current, delta: attempts.previous, deltaLabel: 'tháng trước', trend: attempts.trend, link: '/admin/exams' },
      { key: 'submissions', label: 'Bài chờ chấm', value: submissionsPending, delta: submissionsNew.current, deltaLabel: 'bài nộp tháng này', trend: submissionsNew.trend, link: '/admin/grades' },
      { key: 'ai', label: 'Câu AI chờ duyệt', value: aiPending, delta: null, deltaLabel: null, trend: null, link: '/admin/ai-questions' }
    ];

    // Việc cần xử lý: chỉ liệt kê mục có số > 0
    const todos = [
      { key: 'submissions', label: 'Bài viết / nói chờ chấm', count: submissionsPending, link: '/admin/grades' },
      { key: 'ai', label: 'Câu hỏi AI chờ duyệt', count: aiPending, link: '/admin/ai-questions' },
      ...(isAdmin
        ? [
            { key: 'drafts', label: 'Đề đồng bộ đang ở bản nháp', count: syncedDrafts, link: '/admin/exam-sync' },
            { key: 'changed', label: 'Đề có nguồn thay đổi nội dung', count: sourceChanged, link: '/admin/exam-sync' },
            { key: 'locked', label: 'Tài khoản đang bị khóa', count: lockedAccounts, link: '/admin/users' }
          ]
        : [])
    ].filter((t) => t.count > 0);

    return { role: isAdmin ? 'Admin' : 'Teacher', cards, todos, generatedAt: new Date().toISOString() };
  }
};

module.exports = adminDashboardService;
