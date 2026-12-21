/**
 * Migration phân quyền giảng dạy theo khóa học (database/init/13-course-teachers.sql).
 * Chạy được nhiều lần: npm run db:migrate-course-teachers
 */
require('dotenv').config({ quiet: true });
const { pool } = require('../config/db');

const hasColumn = async (table, column) => {
  const [rows] = await pool.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
};

const run = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS course_teachers (
      course_id INT NOT NULL,
      teacher_id INT NOT NULL,
      role ENUM('owner', 'assigned') DEFAULT 'assigned' NOT NULL,
      assigned_by INT DEFAULT NULL,
      assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
      PRIMARY KEY (course_id, teacher_id),
      INDEX idx_course_teachers_teacher (teacher_id),
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
      FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log('✅ Bảng course_teachers sẵn sàng');

  if (await hasColumn('vocabularies', 'created_by')) {
    console.log('ℹ️  vocabularies.created_by đã có');
  } else {
    await pool.query(`
      ALTER TABLE vocabularies
        ADD COLUMN created_by INT NULL DEFAULT NULL AFTER image_url,
        ADD INDEX idx_vocab_course_word (course_id, word),
        ADD CONSTRAINT fk_vocab_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    `);
    console.log('✅ Đã thêm vocabularies.created_by');
  }

  const [[{ unowned }]] = await pool.query(
    'SELECT COUNT(*) AS unowned FROM courses c WHERE NOT EXISTS (SELECT 1 FROM course_teachers ct WHERE ct.course_id = c.id)'
  );
  if (unowned > 0) {
    console.log(`ℹ️  ${unowned} khóa học chưa có giáo viên phụ trách – chỉ Admin sửa được cho tới khi phân công.`);
  }
};

if (require.main === module) {
  run()
    .then(() => console.log('🎉 Xong'))
    .catch((err) => {
      console.error('❌ Migration lỗi:', err.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { run };
