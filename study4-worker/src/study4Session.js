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
  // study4 hỏi lại bằng confirm() (vd "Xóa bài làm đã lưu và bắt đầu...?", "Nộp bài?") -> đồng ý
  page.on('dialog', (d) => d.accept().catch(() => {}));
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

/** Tìm địa chỉ đầy đủ của đề trong catalog (đã cache) */
const resolveTestUrl = async (study4Id) => {
  const { getCatalog } = require('./catalog');
  const { items } = await getCatalog();
  const found = items.find((i) => i.study4Id === Number(study4Id));
  if (!found) {
    throw workerError('NOT_FOUND', `Không tìm thấy đề study4-${study4Id} trong ${items.length} đề của danh sách TOEIC`);
  }
  return found.url;
};

/** Trang đáp án của bài luyện tập có nhiều thẻ audio (mỗi nhóm câu 1 file); full test chỉ có 1 */
const hasPerGroupAudio = (html) => (String(html).match(sel.audioTag) || []).length > 1;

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

/** Bài làm dở từ lần trước: study4 hỏi "Làm bài mới / Khôi phục bài làm" -> chọn làm bài mới */
const dismissUnfinishedAttempt = async (page) => {
  await page.waitForTimeout(2000); // hộp thoại hiện sau khi trang dựng xong
  const dialog = page.locator(sel.openDialog);
  if ((await dialog.count()) === 0) return false;
  const fresh = dialog.first().getByRole('button', { name: sel.startFreshButtonText });
  if ((await fresh.count()) === 0) return false;
  await fresh.click({ timeout: 10000 });
  await dialog.first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await page.waitForSelector(sel.questionRadio, { timeout: 60000 });
  return true;
};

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
const crawlExam = async (study4Id, { onStage = () => {}, testUrl = null } = {}) => {
  const ctx = await getContext();
  const page = await lightPage(ctx);
  try {
    onStage('open_test');
    // Trang đề phải có đuôi tên đề (/tests/<id>/<slug>/); /tests/<id>/ không phải trang đề
    const url = testUrl || (await resolveTestUrl(study4Id));
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await assertNotBlocked(page);
    if (!(await isLoggedInOnPage(page))) {
      throw workerError('LOGIN_REQUIRED', 'Phiên study4 đã hết hạn. Chạy "npm run login" trong study4-worker để đăng nhập lại.');
    }

    const partIds = await page.locator(sel.practicePartInputs(study4Id)).evaluateAll((els) => els.map((e) => e.value));

    // Kết quả cũ của tài khoản: chỉ dùng nếu trang đáp án có audio theo từng nhóm (bài luyện tập đủ phần)
    let resultUrl = null;
    let cached = null;
    const previousLinks = [
      ...new Set(
        (await page.locator(sel.previousResultLink(study4Id)).evaluateAll((els) => els.map((a) => a.getAttribute('href'))))
          .map(normalizeResultUrl)
          .filter(Boolean)
      )
    ].slice(0, 3);
    for (const url of previousLinks) {
      onStage('check_previous');
      await page.goto(`${url}details/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await assertNotBlocked(page);
      const html = await page.content();
      if (hasPerGroupAudio(html)) {
        resultUrl = url;
        cached = html;
        break;
      }
    }

    if (!resultUrl) {
      onStage('take_test');
      // Luyện tập chọn đủ các phần (có audio từng nhóm); không đọc được danh sách phần thì làm full test
      const takeUrl =
        partIds.length > 0
          ? `${config.study4Base}/tests/${study4Id}/practice/?${partIds.map((id) => `part=${encodeURIComponent(id)}`).join('&')}`
          : `${config.study4Base}/tests/${study4Id}/start/`;
      await page.goto(takeUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await assertNotBlocked(page);
      await page.waitForSelector(sel.questionRadio, { timeout: 60000 });
      await dismissUnfinishedAttempt(page);
      await answerAllFirstOption(page);

      onStage('submit');
      const submit = page.locator(sel.submitButton);
      if ((await submit.count()) > 0) await submit.first().click({ timeout: 15000 });
      else if (!(await clickByText(page, sel.submitButtonText))) {
        throw workerError('LAYOUT', 'Không tìm thấy nút nộp bài trên trang làm bài (study4 có thể đã đổi giao diện).');
      }
      // Hộp "Bạn có chắc muốn nộp bài?" -> bấm "Nộp bài" bên trong hộp
      const modal = page.locator(sel.confirmModal).filter({ has: page.getByRole('button', { name: sel.confirmButtonText }) });
      try {
        await modal.first().waitFor({ state: 'visible', timeout: 8000 });
        await modal.first().getByRole('button', { name: sel.confirmButtonText }).first().click({ timeout: 10000 });
      } catch {
        // không có hộp xác nhận: có thể đã chuyển trang luôn
      }
      await page.waitForURL(sel.resultUrlPattern, { timeout: 120000 });
      resultUrl = normalizeResultUrl(page.url());
    }

    if (!resultUrl) throw workerError('LAYOUT', 'Không xác định được trang kết quả sau khi nộp bài.');

    onStage('fetch_result');
    await page.goto(resultUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await assertNotBlocked(page);
    const resultHtml = await page.content();

    onStage('fetch_details');
    let detailsHtml = cached;
    if (!detailsHtml) {
      await page.goto(`${resultUrl}details/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await assertNotBlocked(page);
      detailsHtml = await page.content();
    }

    return { resultUrl, resultHtml, detailsHtml };
  } finally {
    await page.close().catch(() => {});
    scheduleIdleClose();
  }
};

module.exports = { getContext, closeBrowser, checkLogin, crawlExam, normalizeResultUrl, hasPerGroupAudio, workerError };
