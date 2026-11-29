const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Nạp biến môi trường từ backend/.env trước khi khởi tạo pool
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { pool } = require('../config/db');

// Mã lỗi MySQL cho trường hợp cột, index hoặc bảng đã tồn tại (an toàn khi chạy lại)
const IDEMPOTENT_ERROR_CODES = new Set([
  1050, // ER_TABLE_EXISTS_ERROR
  1060, // ER_DUP_FIELDNAME
  1061  // ER_DUP_KEYNAME
]);

/**
 * Tách nội dung file SQL thành các câu lệnh riêng lẻ, loại bỏ comment dòng (--).
 */
const splitSqlStatements = (sqlContent) => {
  const withoutLineComments = sqlContent
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  return withoutLineComments
    .split(';')
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0);
};

const runWeek1Migration = async () => {
  const sqlFilePath = path.resolve(__dirname, '../../../database/init/08-ai-and-sync.sql');

  if (!fs.existsSync(sqlFilePath)) {
    console.error(`❌ Không tìm thấy file migration: ${sqlFilePath}`);
    process.exit(1);
  }

  console.log('🚀 [Week 1 Migration] Bắt đầu thực thi 08-ai-and-sync.sql...');

  const sqlContent = fs.readFileSync(sqlFilePath, 'utf-8');
  const statements = splitSqlStatements(sqlContent);

  let executed = 0;
  let skipped = 0;

  try {
    for (const statement of statements) {
      const preview = statement.replace(/\s+/g, ' ').slice(0, 80);
      try {
        await pool.query(statement);
        executed += 1;
        console.log(`✅ Đã thực thi: ${preview}...`);
      } catch (err) {
        if (IDEMPOTENT_ERROR_CODES.has(err.errno)) {
          skipped += 1;
          console.log(`⏩ Đã tồn tại, bỏ qua (${err.code}): ${preview}...`);
        } else {
          throw err;
        }
      }
    }

    console.log(
      `\n🎉 [Week 1 Migration] Hoàn tất! Thực thi: ${executed}, Bỏ qua (đã có): ${skipped}.`
    );
  } catch (err) {
    console.error('❌ [Week 1 Migration] Lỗi:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
    console.log('🔒 Đã đóng kết nối pool MySQL.');
  }
};

runWeek1Migration();
