/**
 * Kiểm tra nhanh không cần backend:
 *   npm run check                       đọc catalog + kiểm tra phiên đăng nhập
 *   npm run check -- --exam 6852        lấy thử 1 đề, lưu 2 file HTML vào data/
 *   npm run check -- --exam 6852 --headed   xem trình duyệt chạy (dùng ở Giai đoạn 0 để soát selector)
 */
const fs = require('fs');
const path = require('path');
const { config } = require('../src/config');

const args = process.argv.slice(2);
const examIdx = args.indexOf('--exam');
const examId = examIdx >= 0 ? Number(args[examIdx + 1]) : null;
if (args.includes('--headed')) config.headless = false;

const session = require('../src/study4Session');
const catalog = require('../src/catalog');

(async () => {
  const { items } = await catalog.getCatalog({ pages: 1 });
  console.log(`📚 Catalog trang 1: ${items.length} đề, ví dụ: ${items.slice(0, 3).map((i) => `${i.sourceExamId} "${i.title}"`).join(', ')}`);

  const { loggedIn } = await session.checkLogin();
  console.log(loggedIn ? '✅ Đã đăng nhập study4' : '⚠️  Chưa đăng nhập study4 (chạy: npm run login)');

  if (examId) {
    console.log(`⏳ Lấy đề study4-${examId}...`);
    const r = await session.crawlExam(examId, { onStage: (s) => console.log(`   • ${s}`) });
    const audios = (r.detailsHtml.match(/<audio[\s>]/g) || []).length;
    console.log(`   trang đáp án có ${audios} thẻ audio${audios > 1 ? ' (theo từng nhóm, đúng)' : ' (CHƯA đúng: cần bài luyện tập đủ phần)'}`);
    const dir = path.join(__dirname, '../data');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `study4-${examId}-details.html`), r.detailsHtml);
    fs.writeFileSync(path.join(dir, `study4-${examId}-result.html`), r.resultHtml);
    console.log(`✅ ${r.resultUrl}\n   Đã lưu data/study4-${examId}-details.html và -result.html`);
  }
  await session.closeBrowser();
})().catch(async (err) => {
  console.error(`❌ [${err.code || 'ERROR'}] ${err.message}`);
  await session.closeBrowser();
  process.exit(1);
});
