/**
 * Mở cửa sổ trình duyệt thật để bạn TỰ đăng nhập study4 (email hoặc Facebook).
 * Phiên đăng nhập được lưu vào profile (~/.vibeenglish/study4-profile); worker dùng lại phiên đó.
 * Không lưu mật khẩu ở đâu cả. Đăng nhập xong thì đóng cửa sổ trình duyệt.
 *
 *   npm run login
 */
const { config } = require('../src/config');
const sel = require('../src/selectors');
const { getContext, closeBrowser } = require('../src/study4Session');

(async () => {
  console.log(`🔐 Mở trình duyệt với profile: ${config.profileDir}`);
  console.log('   Hãy đăng nhập study4 trong cửa sổ vừa mở, rồi ĐÓNG cửa sổ trình duyệt để lưu phiên.');
  const ctx = await getContext({ headless: false });
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.goto(`${config.study4Base}/login/`);

  await new Promise((resolve) => ctx.on('close', resolve));
  await closeBrowser(); // chắc chắn bỏ trình duyệt cũ trước khi mở lại để kiểm tra

  // Kiểm tra lại bằng phiên vừa lưu
  const check = await getContext({ headless: true });
  const p = await check.newPage();
  await p.goto(`${config.study4Base}/tests/toeic/`, { waitUntil: 'domcontentloaded' });
  const loggedIn = (await p.locator(sel.loginLink).count()) === 0;
  await closeBrowser();
  console.log(loggedIn ? '✅ Đã lưu phiên đăng nhập study4.' : '⚠️  Chưa thấy đăng nhập. Chạy lại "npm run login".');
  process.exit(loggedIn ? 0 : 1);
})().catch((err) => {
  console.error('❌', err.message);
  process.exit(1);
});
