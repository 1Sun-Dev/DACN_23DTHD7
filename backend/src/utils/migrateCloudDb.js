const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

// Nạp biến môi trường từ file .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config(); // fallback nếu chạy từ thư mục khác

const runMigration = async () => {
  console.log('===========================================================');
  console.log('🚀 [Cloud Database Migration] Khởi động trình di chuyển CSDL');
  console.log('===========================================================');
  console.log(`📡 Host: ${process.env.DB_HOST || 'localhost'}`);
  console.log(`🔌 Port: ${process.env.DB_PORT || 3306}`);
  console.log(`📂 Database: ${process.env.DB_NAME || 'website_learnenglish'}`);
  console.log(`🔒 SSL: ${process.env.DB_SSL === 'true' ? 'Bật (rejectUnauthorized: false)' : 'Tắt'}`);

  // Tìm thư mục chứa file SQL (database/init)
  const candidateDirs = [
    path.resolve(__dirname, '../../../database/init'),
    path.resolve(process.cwd(), '../database/init'),
    path.resolve(process.cwd(), 'database/init')
  ];

  const initDir = candidateDirs.find((d) => fs.existsSync(d));

  if (!initDir) {
    console.error('❌ Không tìm thấy thư mục database/init chứa các file .sql');
    process.exit(1);
  }

  console.log(`📁 Thư mục SQL scripts: ${initDir}\n`);

  // Đọc danh sách các file .sql và sắp xếp theo thứ tự số (01 -> 06,...)
  const sqlFiles = fs
    .readdirSync(initDir)
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

  if (sqlFiles.length === 0) {
    console.warn('⚠️ Không tìm thấy file .sql nào trong thư mục database/init');
    return;
  }

  console.log(`📋 Tìm thấy ${sqlFiles.length} file migration cần thực thi:`);
  sqlFiles.forEach((file, index) => {
    console.log(`   ${index + 1}. ${file}`);
  });
  console.log('');

  // Cấu hình kết nối MySQL với multipleStatements = true
  const connectionConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'website_learnenglish',
    multipleStatements: true,
    timezone: '+07:00'
  };

  if (process.env.DB_SSL === 'true') {
    connectionConfig.ssl = { rejectUnauthorized: false };
  }

  let connection;
  try {
    console.log('🔌 Đang kết nối tới MySQL...');
    connection = await mysql.createConnection(connectionConfig);
    console.log('✅ Kết nối MySQL thành công!\n');

    for (let i = 0; i < sqlFiles.length; i++) {
      const file = sqlFiles[i];
      const filePath = path.join(initDir, file);
      console.log(`⏳ [${i + 1}/${sqlFiles.length}] Đang thực thi: ${file}...`);

      const sqlContent = fs.readFileSync(filePath, 'utf-8');

      if (!sqlContent.trim()) {
        console.log(`   ⏩ File trống, bỏ qua: ${file}`);
        continue;
      }

      await connection.query(sqlContent);
      console.log(`   ✅ Thành công: ${file}\n`);
    }

    console.log('===========================================================');
    console.log('🎉 [MIGRATION COMPLETE] Toàn bộ CSDL đã khởi tạo thành công!');
    console.log('===========================================================');
  } catch (error) {
    console.error('\n❌ [MIGRATION FAILED] Lỗi trong quá trình chạy migration:');
    console.error(`   Message: ${error.message}`);
    if (error.sqlMessage) console.error(`   SQL Error: ${error.sqlMessage}`);
    if (error.sql) console.error(`   Near SQL: ${error.sql.substring(0, 150)}...`);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('🔒 Đã đóng kết nối CSDL an toàn.');
    }
  }
};

if (require.main === module) {
  runMigration();
}

module.exports = runMigration;
