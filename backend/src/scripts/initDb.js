const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');

const initDatabase = async () => {
  try {
    const sqlPath = path.resolve(__dirname, '../../../database/init/01-init.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    console.log('🔄 Đang khởi tạo bảng CSDL từ:', sqlPath);

    const connection = await pool.getConnection();
    try {
      // Tách các câu lệnh theo dấu chấm phẩy
      const statements = sql
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      for (const statement of statements) {
        await connection.query(statement);
      }

      console.log('✅ Khởi tạo toàn bộ bảng CSDL thành công!');
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('❌ Lỗi khi khởi tạo CSDL:', error.message);
  } finally {
    await pool.end();
  }
};

initDatabase();
