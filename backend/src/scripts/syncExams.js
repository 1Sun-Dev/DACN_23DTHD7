/**
 * Đồng bộ đề thi bằng dòng lệnh (trigger_type = cli trong exam_sync_logs).
 *
 *   npm run exam:sync                                   -> đọc feed EXAM_SOURCE_URL (hoặc feed mẫu)
 *   npm run exam:sync -- path/to/feed.json              -> nhập ExamFeed JSON (1 đề, mảng, hoặc { exams: [...] })
 *   npm run exam:sync -- --study4 details.html [result.html]  -> nhập HTML trang study4
 *
 * Kết nối DB theo backend/.env. Mã thoát 1 khi lượt đồng bộ FAILED.
 */
const fs = require('fs/promises');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const examSyncService = require('../services/examSyncService');
const { pool } = require('../config/db');

const USAGE = `Cách dùng:
  npm run exam:sync
  npm run exam:sync -- <feed.json>
  npm run exam:sync -- --study4 <details.html> [result.html]`;

const readFile = (file) => fs.readFile(path.resolve(process.cwd(), file), 'utf-8');

const run = async (args) => {
  if (args.includes('-h') || args.includes('--help')) {
    console.log(USAGE);
    return null;
  }

  if (args.length === 0) {
    console.log(`🌐 Đọc feed: ${process.env.EXAM_SOURCE_URL?.trim() || 'feed mẫu có sẵn (EXAM_SOURCE_URL trống)'}`);
    return examSyncService.checkAndSyncExams({ triggerType: 'cli', triggeredBy: null });
  }

  const ctx = { triggerType: 'cli', triggeredBy: null };
  if (args[0] === '--study4') {
    if (!args[1]) throw new Error(`Thiếu file details.html\n${USAGE}`);
    console.log(`📄 Nhập HTML study4: ${args[1]}${args[2] ? ` + ${args[2]}` : ''}`);
    const detailsHtml = await readFile(args[1]);
    const resultHtml = args[2] ? await readFile(args[2]) : undefined;
    return examSyncService.importFromStudy4Html({ detailsHtml, resultHtml }, ctx);
  }

  console.log(`📄 Nhập ExamFeed JSON: ${args[0]}`);
  let payload;
  try {
    payload = JSON.parse(await readFile(args[0]));
  } catch (err) {
    throw new Error(`Không đọc được JSON: ${err.message}`);
  }
  return examSyncService.importFromPayload(payload, { ...ctx, sourceName: path.basename(args[0]) });
};

const printResult = (r) => {
  console.log(`\nKết quả: ${r.status}  (log #${r.logId ?? '—'}, ${r.executionTimeMs ?? 0} ms)`);
  console.log(`  Đề mới: ${r.newExamsCount || 0} | Đề đổi nội dung: ${r.changedCount || 0} | Đề lỗi: ${r.failedCount || 0} | Câu bị loại: ${r.droppedQuestions || 0}`);
  for (const item of r.results || []) {
    const line = `  - [${item.outcome}] ${item.sourceExamId || '?'} ${item.title || ''}`.trimEnd();
    console.log(item.errors?.length ? `${line}: ${item.errors.join('; ')}` : line);
  }
  if (r.error) console.log(`  Lỗi: ${r.error}`);
  (r.parserWarnings || []).forEach((w) => console.log(`  ⚠️ ${w}`));
};

run(process.argv.slice(2))
  .then((result) => {
    if (!result) return;
    printResult(result);
    if (result.status === 'FAILED') process.exitCode = 1;
  })
  .catch((err) => {
    console.error(`❌ ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end().catch(() => {}));
