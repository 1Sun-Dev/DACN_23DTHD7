/** Dùng cho test CLI: không mở kết nối DB thật, in trigger_type của log để test kiểm tra */
const db = require('../../src/config/db');
db.pool.end = async () => {};
const store = require('./fakeExamSyncModel');
process.on('exit', () => {
  const log = store.logs[store.logs.length - 1];
  if (log) process.stdout.write(`trigger=${log.trigger_type}\n`);
});
