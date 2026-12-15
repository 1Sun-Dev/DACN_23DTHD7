/**
 * Làm sạch HTML trang study4 đã lưu (khi đang đăng nhập) thành file mẫu an toàn để commit / dùng test:
 * chỉ giữ phần đề + đáp án, bỏ header, tài khoản, email, token, script.
 *
 * Dùng:
 *   node src/scripts/scrubStudy4Fixture.js <đáp-án-chi-tiết.html> [kết-quả-thi.html] [--out <thư mục>]
 * Kết quả: study4-<id>-details.html (+ study4-<id>-result.html) trong thư mục --out
 * (mặc định: tests/fixtures/study4).
 */
const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');

const EMAIL_REGEX = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const FORBIDDEN_PATTERNS = [/csrf/i, /\/logout\//i, /sessionid/i, /user-topnav-profile/i];

const buildDocument = ({ title, canonical, body }) =>
  `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>
<link rel="canonical" href="${canonical}">
</head>
<body>
${body}
</body>
</html>
`;

const stripUnsafe = ($, $root) => {
  $root.find('script, style, noscript, iframe, form, link, meta').remove();
  $root.find('*').each((_, el) => {
    for (const attr of Object.keys(el.attribs || {})) {
      if (/^on/i.test(attr)) $(el).removeAttr(attr);
    }
  });
};

const assertClean = (html, label) => {
  const emails = (html.match(EMAIL_REGEX) || []).filter((e) => !/\.(png|jpe?g|gif|webp|mp3)$/i.test(e));
  const hits = FORBIDDEN_PATTERNS.filter((re) => re.test(html)).map(String);
  if (emails.length > 0 || hits.length > 0) {
    throw new Error(
      `${label}: còn dữ liệu nhạy cảm sau khi làm sạch (email: ${emails.length}, mẫu cấm: ${hits.join(', ') || 'không'})`
    );
  }
};

const extractExamId = (canonical) => {
  const match = String(canonical || '').match(/\/tests\/(\d+)\//);
  if (!match) throw new Error(`Không xác định được ID đề từ canonical URL: ${canonical}`);
  return match[1];
};

const scrubDetails = (html) => {
  const $ = cheerio.load(html);
  const canonical = $('link[rel="canonical"]').attr('href') || '';
  const $content = $('.test-content').first();
  if ($content.length === 0 || $content.find('.question-wrapper').length === 0) {
    throw new Error('File "Đáp án chi tiết" không có khối .test-content chứa câu hỏi');
  }

  // Giữ thanh tab tên Part (Part 1..7) để parser xác định Part theo nhãn
  const tabLinks = $('a[href^="#partcontent-"]')
    .toArray()
    .map((a) => `<li><a href="${$(a).attr('href')}">${$(a).text().trim()}</a></li>`)
    .join('');

  stripUnsafe($, $content);
  const body = `<ul class="study4-part-tabs">${tabLinks}</ul>\n${$.html($content)}`;
  return {
    id: extractExamId(canonical),
    html: buildDocument({ title: $('title').text().trim(), canonical, body })
  };
};

const scrubResult = (html) => {
  const $ = cheerio.load(html);
  const canonical = $('link[rel="canonical"]').attr('href') || '';
  const lists = $('.result-answers-list');
  if (lists.length === 0) throw new Error('File "Kết quả thi" không có bảng đáp án .result-answers-list');

  const answerBlocks = lists
    .toArray()
    .map((list) => {
      const heading = $(list).prev().text().trim();
      const $list = $(list).clone();
      stripUnsafe($, $list);
      return `<h3>${heading}</h3>\n${$.html($list)}`;
    })
    .join('\n');

  const tagTables = $('table.table-striped')
    .toArray()
    .filter((t) => $(t).closest('.tab-pane').attr('id') !== 'nav-overview')
    .map((t) => {
      const $t = $(t).clone();
      stripUnsafe($, $t);
      return `<div class="table-wrapper">${$.html($t)}</div>`;
    })
    .join('\n');

  const body = `<div class="result-answers">\n${answerBlocks}\n</div>\n<div class="result-tags">\n${tagTables}\n</div>`;
  return {
    id: extractExamId(canonical),
    html: buildDocument({ title: $('title').text().trim(), canonical, body })
  };
};

const main = () => {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const outDir = path.resolve(outIdx >= 0 ? args[outIdx + 1] : path.join(__dirname, '../../tests/fixtures/study4'));
  const [detailsPath, resultPath] = args.filter((_, i) => outIdx < 0 || (i !== outIdx && i !== outIdx + 1));

  if (!detailsPath) {
    console.error('Dùng: node src/scripts/scrubStudy4Fixture.js <đáp-án-chi-tiết.html> [kết-quả-thi.html] [--out <thư mục>]');
    process.exit(1);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const details = scrubDetails(fs.readFileSync(detailsPath, 'utf8'));
  assertClean(details.html, 'details');
  const detailsOut = path.join(outDir, `study4-${details.id}-details.html`);
  fs.writeFileSync(detailsOut, details.html);
  console.log(`✅ ${detailsOut} (${Math.round(details.html.length / 1024)} KB)`);

  if (resultPath) {
    const result = scrubResult(fs.readFileSync(resultPath, 'utf8'));
    if (result.id !== details.id) {
      throw new Error(`Hai file thuộc 2 đề khác nhau (${details.id} vs ${result.id})`);
    }
    assertClean(result.html, 'result');
    const resultOut = path.join(outDir, `study4-${result.id}-result.html`);
    fs.writeFileSync(resultOut, result.html);
    console.log(`✅ ${resultOut} (${Math.round(result.html.length / 1024)} KB)`);
  }
};

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  }
}

module.exports = { scrubDetails, scrubResult, assertClean };
