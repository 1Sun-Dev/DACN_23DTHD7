const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

// Cấu hình Connection Pool kết nối MySQL
const poolConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'website_learnenglish',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
  queueLimit: 0,
  timezone: '+07:00',
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
};

// Hỗ trợ kết nối SSL linh hoạt cho Cloud MySQL (Aiven, AWS RDS, PlanetScale,...)
if (process.env.DB_SSL === 'true') {
  poolConfig.ssl = { rejectUnauthorized: false };
}

const pool = mysql.createPool(poolConfig);

// Hàm kiểm tra kết nối CSDL khi cần thiết
const testConnection = async () => {
  try {
    const connection = await pool.getConnection();
    console.log('✅ [Database] Kết nối MySQL thành công!');
    connection.release();
    return true;
  } catch (error) {
    console.warn('⚠️ [Database] Không thể kết nối MySQL:', error.message);
    return false;
  }
};

module.exports = {
  pool,
  testConnection
};
