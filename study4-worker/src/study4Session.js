const fs = require('fs');
const { config } = require('./config');
const sel = require('./selectors');

/**
 * Trình duyệt Playwright dùng profile lưu sẵn (~/.vibeenglish/study4-profile): bạn đăng nhập study4
 * một lần bằng `npm run login`, worker dùng lại phiên đó. Không lưu mật khẩu study4 ở đâu cả.
 */

let contextPromise = null;
let idleTimer = null;
const IDLE_CLOSE_MS = 5 * 60 * 1000;

const workerError = (code, message) => {
  const err = new Error(message);
  err.code = code;
  return err;
};

const getContext = async ({ headless = config.headless } = {}) => {
  if (!contextPromise) {
    const { chromium } = require('playwright');
    fs.mkdirSync(config.profileDir, { recursive: true });
    contextPromise = chromium
      .launchPersistentContext(config.profileDir, {
        headless,
        userAgent: config.userAgent,
        locale: 'vi-VN',
        viewport: { width: 1366, height: 900 }
      })
      .then((ctx) => {
        // Cửa sổ bị đóng (bởi người dùng hoặc trình duyệt lỗi) -> lần sau mở lại trình duyệt mới
        ctx.on('close', () => {
          contextPromise = null;
        });
        return ctx;
      })
      .catch((err) => {
        contextPromise = null;
        throw workerError(
          'BROWSER',
          `Không mở được Chromium: ${err.message}. Chạy "npx playwright install chromium" trong thư mục study4-worker.`
        );
      });
  }
  clearTimeout(idleTimer);
  return contextPromise;
};

/** Đóng trình duyệt sau một lúc không dùng để trả RAM */
const scheduleIdleClose = () => {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => closeBrowser().catch(() => {}), IDLE_CLOSE_MS);
  idleTimer.unref?.();
};

const closeBrowser = async () => {
  clearTimeout(idleTimer);
  if (!contextPromise) return;
  const ctx = await contextPromise.catch(() => null);
  contextPromise = null;
  if (ctx) await ctx.close().catch(() => {});
};

/** Không tải ảnh/âm thanh/phông chữ khi cào: nhanh hơn, ít tải cho study4 */
const lightPage = async (ctx) => {
  const page = await ctx.newPage();
  await page.route('**/*', (route) => {
    const type = route.request().resourceType();
    if (['image', 'media', 'font'].includes(type)) return route.abort();
    return route.continue();
  });
  return page;
};

const assertNotBlocked = async (page) => {
  const title = await page.title().catch(() => '');
  if (sel.blockedTitle.test(title)) {
    throw workerError('BLOCKED', 'study4 đang chặn truy cập tự động (Cloudflare). Đã dừng, không vượt chặn.');
  }
};

const isLoggedInOnPage = async (page) => (await page.locator(sel.loginLink).count()) === 0;

/**
 * Kiểm tra phiên đăng nhập (mở trang danh sách đề). Kết quả được cache trong health.
 */
const checkLogin = async () => {
  const ctx = await getContext();
  const page = await lightPage(ctx);
  try {
    await page.goto(`${config.study4Base}/tests/toeic/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await assertNotBlocked(page);
    return { loggedIn: await isLoggedInOnPage(page) };
  } finally {
    await page.close().catch(() => {});
    scheduleIdleClose();
  }
};

const normalizeResultUrl = (url) => {
  const u = new URL(url, config.study4Base);
  const m = u.pathname.match(sel.resultUrlPattern);
  if (!m) return null;
  return `${config.study4Base}${m[0].endsWith('/') ? m[0] : `${m[0]}/`}`;
};

/** Chọn phương án đầu tiên cho mọi nhóm radio (chỉ để nộp bài mở đáp án) */
const answerAllFirstOption = (page) =>
  page.evaluate((radioSelector) => {
    const names = new Set();
    document.querySelectorAll(radioSelector).forEach((input) => {
      if (!input.name || names.has(input.name)) return;
      names.add(input.name);
      input.click();
    });
    return names.size;
  }, sel.questionRadio);

const clickByText = async (page, pattern) => {
  const btn = page.getByRole('button', { name: pattern }).last();
  if ((await btn.count()) === 0) return false;
  await btn.click({ timeout: 10000 });
  return true;
};

/**
 * Lấy 2 trang HTML ("Đáp án chi tiết" + "Kết quả") của 1 đề.
 * Tài khoản đã từng làm đề thì dùng lại kết quả cũ; chưa thì làm full test, điền đại, nộp.
 * @param {number} study4Id
 * @param {{ onStage?: (stage: string) => void }} opts
 */
const crawlExam = async (study4Id, { onStage = () => {} } = {}) => {
  const ctx = await getContext();
  const page = await lightPage(ctx);
  try {
    onStage('open_test');
    await page.goto(`${config.study4Base}/tests/${study4Id}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await assertNotBlocked(page);
    if (!(await isLoggedInOnPage(page))) {
      throw workerError('LOGIN_REQUIRED', 'Phiên study4 đã hết hạn. Chạy "npm run login" trong study4-worker để đăng nhập lại.');
    }

    let resultUrl = null;
    const previous = page.locator(sel.previousResultLink(study4Id));
    if ((await previous.count()) > 0) {
      resultUrl = normalizeResultUrl(await previous.first().getAttribute('href'));
    }

    if (!resultUrl) {
      onStage('take_test');
      await page.goto(`${config.study4Base}/tests/${study4Id}/start/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await assertNotBlocked(page);
      await page.waitForSelector(sel.questionRadio, { timeout: 60000 });
      await answerAllFirstOption(page);

      onStage('submit');
      page.on('dialog', (d) => d.accept().catch(() => {}));
      if (!(await clickByText(page, sel.submitButtonText))) {
        throw workerError('LAYOUT', 'Không tìm thấy nút nộp bài trên trang làm bài (study4 có thể đã đổi giao diện).');
      }
      // Hộp xác nhận dạng modal (nếu có)
      await page.waitForTimeout(1500);
      if (!sel.resultUrlPattern.test(page.url())) await clickByText(page, sel.confirmButtonText).catch(() => {});
      await page.waitForURL(sel.resultUrlPattern, { timeout: 90000 });
      resultUrl = normalizeResultUrl(page.url());
    }

    if (!resultUrl) throw workerError('LAYOUT', 'Không xác định được trang kết quả sau khi nộp bài.');

    onStage('fetch_result');
    await page.goto(resultUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await assertNotBlocked(page);
    const resultHtml = await page.content();

    onStage('fetch_details');
    await page.goto(`${resultUrl}details/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await assertNotBlocked(page);
    const detailsHtml = await page.content();

    return { resultUrl, resultHtml, detailsHtml };
  } finally {
    await page.close().catch(() => {});
    scheduleIdleClose();
  }
};

module.exports = { getContext, closeBrowser, checkLogin, crawlExam, normalizeResultUrl, workerError };
