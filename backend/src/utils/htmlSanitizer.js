const cheerio = require('cheerio');

/**
 * Lọc HTML đoạn văn (Part 6/7) lấy từ nguồn ngoài theo danh sách cho phép (allowlist),
 * để frontend có thể render an toàn bằng dangerouslySetInnerHTML.
 * - Thẻ ngoài danh sách: giữ nội dung chữ, bỏ thẻ (unwrap).
 * - Thẻ nguy hiểm (script, style, iframe...): xóa cả nội dung.
 * - Thuộc tính: chỉ giữ những thuộc tính an toàn; URL ảnh chỉ nhận http/https.
 */
const ALLOWED_TAGS = new Set([
  'p', 'br', 'b', 'strong', 'i', 'em', 'u', 'span', 'div', 'blockquote',
  'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'sup', 'sub', 'hr', 'img'
]);

const DROP_WITH_CONTENT = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template',
  'form', 'input', 'button', 'select', 'textarea', 'svg', 'math', 'link', 'meta'
]);

const ALLOWED_ATTRS = {
  img: new Set(['src', 'alt']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan'])
};

const isSafeHttpUrl = (value, baseUrl) => {
  try {
    const url = new URL(String(value || '').trim(), baseUrl || undefined);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
};

/**
 * @param {string} html
 * @param {{ baseUrl?: string }} [options] baseUrl dùng để chuyển src ảnh tương đối thành tuyệt đối
 * @returns {string}
 */
const sanitizePassageHtml = (html, { baseUrl } = {}) => {
  if (typeof html !== 'string' || !html.trim()) return '';

  const $ = cheerio.load(html, null, false);

  $('*').each((_, el) => {
    if (!el.tagName) return;
    const tag = el.tagName.toLowerCase();
    if (DROP_WITH_CONTENT.has(tag)) {
      $(el).remove();
    }
  });

  // Duyệt từ trong ra ngoài để unwrap an toàn với thẻ lồng nhau
  const elements = $('*').toArray().reverse();
  for (const el of elements) {
    if (!el.tagName) continue;
    const tag = el.tagName.toLowerCase();
    const $el = $(el);

    if (!ALLOWED_TAGS.has(tag)) {
      $el.replaceWith($el.contents());
      continue;
    }

    const allowed = ALLOWED_ATTRS[tag] || new Set();
    for (const attr of Object.keys(el.attribs || {})) {
      if (!allowed.has(attr.toLowerCase())) {
        $el.removeAttr(attr);
      }
    }

    if (tag === 'img') {
      const safeSrc = isSafeHttpUrl($el.attr('src'), baseUrl);
      if (!safeSrc) {
        $el.remove();
      } else {
        $el.attr('src', safeSrc);
      }
    }
  }

  return $.html().trim();
};

module.exports = {
  sanitizePassageHtml,
  isSafeHttpUrl
};
