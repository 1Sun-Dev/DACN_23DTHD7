/**
 * Migration đồng bộ study4 qua worker (database/init/14-exam-crawl-jobs.sql). Chạy lại an toàn:
 *   npm run db:migrate-exam-crawler
 */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');

const SQL_FILE = path.resolve(__dirname, '../../../database/init/14-exam-crawl-jobs.sql');

const run = async () => {
  const statements = fs
    .readFileSync(SQL_FILE, 'utf8')
    .replace(/^--.*$/gm, '')
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sql of statements) await pool.query(sql);
  console.log('✅ exam_crawl_jobs, exam_crawl_items sẵn sàng; exam_sync_logs nhận trigger_type "crawler"');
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
