const cheerio = require('cheerio');
const { config } = require('./config');

/**
 * Danh sách đề TOEIC trên study4. Trang /tests/toeic/ là HTML tĩnh nên đọc bằng HTTP thường
 * (không cần trình duyệt, không cần đăng nhập).
 */

const CACHE_MS = 60 * 60 * 1000;
let cache = null;

const toInt = (text) => {
  const m = String(text || '').match(/(\d+)/);
  return m ? Number(m[1]) : null;
};

/** HTML 1 trang danh sách -> { items, maxPage } */
const parseCatalogPage = (html) => {
  const $ = cheerio.load(html);
  const items = [];
  const seen = new Set();

  $('.testitem-wrapper').each((_, el) => {
    const card = $(el);
    const href = card.find('a[href^="/tests/"]').first().attr('href') || '';
    const m = href.match(/^\/tests\/(\d+)\/([^/]+)\/?$/);
    if (!m || seen.has(m[1])) return;
    seen.add(m[1]);

    const info = card.find('.testitem-info').text().replace(/\s+/g, ' ');
    const parts = info.match(/(\d+)\s*phần thi/i);
    const questions = info.match(/(\d+)\s*câu hỏi/i);
    const minutes = info.match(/(\d+)\s*phút/i);
    items.push({
      sourceExamId: `study4-${m[1]}`,
      study4Id: Number(m[1]),
      title: card.find('.testitem-title').first().text().replace(/\s+/g, ' ').trim(),
      url: `${config.study4Base}/tests/${m[1]}/${m[2]}/`,
      parts: parts ? Number(parts[1]) : null,
      questions: questions ? Number(questions[1]) : null,
      durationMinutes: minutes ? Number(minutes[1]) : null,
      tags: card
        .find('.testitem-tags .tag')
        .map((__, t) => $(t).text().trim())
        .get()
    });
  });

  let maxPage = 1;
  $('a[href*="page="]').each((_, a) => {
    const n = toInt(($(a).attr('href') || '').split('page=')[1]);
    if (n && n > maxPage) maxPage = n;
  });

  return { items, maxPage };
};

/** Trang chặn của Cloudflare (không vượt, chỉ nhận diện để báo lỗi) */
const isBlockedHtml = (html) =>
  /<title>\s*(Just a moment|Attention Required)/i.test(html) || /id="challenge-form"|cf-chl-widget/i.test(html);

const fetchPage = async (page, fetchImpl = fetch) => {
  const url = `${config.study4Base}/tests/toeic/${page > 1 ? `?page=${page}` : ''}`;
  const res = await fetchImpl(url, { headers: { 'User-Agent': config.userAgent, 'Accept-Language': 'vi,en;q=0.8' } });
  const html = await res.text();
  if (res.status === 403 || res.status === 503 || isBlockedHtml(html)) {
    const err = new Error('study4 đang chặn truy cập tự động (Cloudflare). Đã dừng, không vượt chặn.');
    err.code = 'BLOCKED';
    throw err;
  }
  if (!res.ok) throw new Error(`study4 trả HTTP ${res.status} khi đọc ${url}`);
  return parseCatalogPage(html);
};

/**
 * @param {{ pages?: number, refresh?: boolean, fetchImpl?: typeof fetch, delayMs?: number }} opts
 */
const getCatalog = async ({ pages, refresh = false, fetchImpl, delayMs = 1500 } = {}) => {
  const wanted = Math.min(Math.max(Number(pages) || config.catalogMaxPages, 1), config.catalogMaxPages);
  if (!refresh && cache && cache.pages >= wanted && Date.now() - cache.at < CACHE_MS) {
    return { items: cache.items, fetchedAt: new Date(cache.at).toISOString(), cached: true };
  }

  const first = await fetchPage(1, fetchImpl);
  const items = [...first.items];
  const last = Math.min(first.maxPage, wanted);
  for (let p = 2; p <= last; p++) {
    await new Promise((r) => setTimeout(r, delayMs));
    const page = await fetchPage(p, fetchImpl);
    page.items.forEach((it) => {
      if (!items.some((x) => x.sourceExamId === it.sourceExamId)) items.push(it);
    });
  }

  cache = { items, pages: wanted, at: Date.now() };
  return { items, fetchedAt: new Date(cache.at).toISOString(), cached: false };
};

const clearCatalogCache = () => {
  cache = null;
};

module.exports = { parseCatalogPage, isBlockedHtml, getCatalog, clearCatalogCache };
