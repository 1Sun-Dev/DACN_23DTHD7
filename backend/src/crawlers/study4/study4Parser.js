const cheerio = require('cheerio');
const S = require('./selectors');

/**
 * Chuyển HTML trang study4 thành ExamFeed (backend/src/schemas/examFeedSchema.json).
 *
 * - detailsHtml (bắt buộc): trang "Đáp án chi tiết" – đề, đáp án, lời giải, transcript, bản dịch.
 * - resultHtml  (tùy chọn): trang "Kết quả thi" – bảng đáp án chuẩn (ưu tiên) + nhãn dạng câu (topic).
 *
 * Parser không kiểm định nghiệp vụ; việc đó do examFeedValidator làm.
 */

const createParseError = (message) => {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
};

const collapseSpaces = (text) => String(text || '').replace(/\s+/g, ' ').trim();

/**
 * HTML -> chữ có xuống dòng theo đoạn/danh sách (giữ cấu trúc "Dịch nghĩa / (A)(B) / Giải thích").
 */
const toText = ($, $el) => {
  if (!$el || $el.length === 0) return null;
  const $clone = $el.clone();
  $clone.find('br').replaceWith('\n');
  $clone.find('p, div, li, tr, h1, h2, h3, h4, h5, h6').each((_, e) => {
    $(e).append('\n');
  });
  const text = $clone
    .text()
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text || null;
};

const partByNumber = (n) => {
  const hit = S.partRanges.find(([, from, to]) => n >= from && n <= to);
  return hit ? hit[0] : null;
};

const imageSrc = ($, img) => $(img).attr('data-src') || $(img).attr('src') || null;

/**
 * Bảng đáp án + nhãn dạng câu từ trang "Kết quả thi".
 */
const parseResultPage = (resultHtml) => {
  const answerKey = {};
  const tags = {};
  if (!resultHtml) return { answerKey, tags };

  const $ = cheerio.load(resultHtml);
  $(S.result.answerItem).each((_, el) => {
    const n = Number(collapseSpaces($(el).find(S.result.answerNumber).text()));
    const key = collapseSpaces($(el).find(S.result.answerKey).text()).toUpperCase();
    if (Number.isInteger(n) && key) answerKey[n] = key;
  });

  $(S.result.tagTable).each((_, table) => {
    if ($(table).closest(S.result.overviewPane).length > 0) return;
    $(table)
      .find('tbody tr')
      .each((__, row) => {
        const tag = collapseSpaces($(row).find('td').first().text());
        if (!tag) return;
        $(row)
          .find(S.result.tagQuestionLink)
          .each((___, a) => {
            const n = Number(collapseSpaces($(a).text()));
            if (!Number.isInteger(n)) return;
            tags[n] ||= [];
            if (!tags[n].includes(tag)) tags[n].push(tag);
          });
      });
  });

  if (Object.keys(answerKey).length === 0) {
    throw createParseError('File "Kết quả thi" không có bảng đáp án (.result-answers-item)');
  }
  return { answerKey, tags };
};

/**
 * @param {{ detailsHtml: string, resultHtml?: string }} input
 * @returns {{ feed: Object, warnings: string[] }}
 */
const parseStudy4Html = ({ detailsHtml, resultHtml } = {}) => {
  if (typeof detailsHtml !== 'string' || !detailsHtml.trim()) {
    throw createParseError('Thiếu HTML trang "Đáp án chi tiết"');
  }

  const $ = cheerio.load(detailsHtml);
  const D = S.details;
  if ($(D.partWrapper).length === 0 || $(D.question).length === 0) {
    throw createParseError('Không phải trang "Đáp án chi tiết" của study4 (không tìm thấy khối câu hỏi)');
  }

  const warnings = [];
  const { answerKey, tags } = parseResultPage(resultHtml);
  const hasResultPage = Object.keys(answerKey).length > 0;

  // Nhãn Part theo tab: #partcontent-19046 -> "Part5"
  const tabLabels = {};
  $(D.partTabLink).each((_, a) => {
    const match = collapseSpaces($(a).text()).match(/^Part\s*([1-7])$/i);
    if (match) tabLabels[$(a).attr('href').slice(1)] = `Part${match[1]}`;
  });

  const parseQuestion = ($q, $item, part) => {
    const n = Number(collapseSpaces($q.find(D.questionNumber).text()));

    const options = {};
    $q.find(D.option).each((_, fc) => {
      const label = String($(fc).find(D.optionInput).attr('value') || '').toUpperCase();
      if (!label) return;
      options[label] = collapseSpaces($(fc).find(D.optionLabel).text()).replace(/^[A-D]\.\s*/, '');
    });

    const textMatch = $q.find(D.correctAnswerText).text().match(/Đáp án đúng:\s*([A-D])/i);
    const fromDetails = textMatch
      ? textMatch[1].toUpperCase()
      : String($q.find(D.correctOptionInput).attr('value') || '').toUpperCase() || null;
    const fromResult = answerKey[n] || null;
    if (fromResult && fromDetails && fromResult !== fromDetails) {
      warnings.push(`Câu ${n}: đáp án trang chi tiết (${fromDetails}) khác trang kết quả (${fromResult}) – dùng ${fromResult}`);
    }
    if (hasResultPage && !fromResult) warnings.push(`Câu ${n}: không có trong bảng đáp án trang kết quả`);

    const topicTags = tags[n] || [];

    return {
      question_number: Number.isInteger(n) ? n : null,
      toeic_part: part,
      question_text: toText($, $q.find(D.questionText)) || '',
      options,
      correct_answer: fromResult || fromDetails,
      explanation_vi: toText($, $item.find(D.explanation)),
      topic: topicTags.length > 0 ? topicTags.join('; ').slice(0, 150) : null
    };
  };

  const groups = [];

  $(D.partWrapper).each((_, partEl) => {
    const $part = $(partEl);
    const paneId = $part.closest('.tab-pane').attr('id');
    const firstNumber = Number(collapseSpaces($part.find(D.questionNumber).first().text()));
    const byNumber = partByNumber(firstNumber);
    const byTab = tabLabels[paneId] || null;
    const part = byTab || byNumber;

    if (!part) {
      warnings.push(`Bỏ qua 1 khối câu hỏi không xác định được Part (câu đầu: ${firstNumber || '?'})`);
      return;
    }
    if (byTab && byNumber && byTab !== byNumber) {
      warnings.push(`Khối bắt đầu từ câu ${firstNumber}: tab ghi ${byTab} nhưng số câu thuộc ${byNumber} – dùng ${byTab}`);
    }

    $part.children().each((__, child) => {
      const $child = $(child);

      // Câu đơn: Part 1, 2, 5
      if ($child.hasClass(D.singleItem)) {
        const $ctx = $child.children(D.contextWrapper);
        const q = parseQuestion($child.find(D.question).first(), $child, part);
        q.audio_url = $ctx.find(D.audioSource).first().attr('src') || null;
        const img = $ctx.find(`${D.contextImage} img`).first();
        q.image_url = img.length ? imageSrc($, img) : null;
        q.transcript = toText($, $ctx.find(`${D.contextTranscript} ${D.collapseBody}`).first());
        groups.push({ toeic_part: part, questions: [q] });
        return;
      }

      // Nhóm câu: Part 3, 4 (audio chung) / 6, 7 (đoạn văn chung)
      if ($child.hasClass(D.groupItem)) {
        const $ctx = $child
          .children(D.contextWrapper)
          .add($child.find(`${D.passageLeftColumn} ${D.contextWrapper}`));

        const $passage = $ctx
          .find(D.contextContent)
          .not(`${D.contextAudio}, ${D.contextImage}, ${D.contextTranscript}`)
          .first();
        // Ảnh lazy-load: đưa data-src vào src để sanitizer giữ đúng URL
        $passage.find('img[data-src]').each((___, img) => {
          $(img).attr('src', $(img).attr('data-src'));
        });

        const transcriptText = toText($, $ctx.find(`${D.contextTranscript} ${D.collapseBody}`).first());
        const isReading = part === 'Part6' || part === 'Part7';

        const items = $child.find(D.question).toArray();
        const questions = items.map((q) => parseQuestion($(q), $(q).closest(`.${D.singleItem}`), part));
        const numbers = questions.map((q) => q.question_number).filter(Boolean);

        groups.push({
          ref: numbers.length ? `${part}-${numbers[0]}-${numbers[numbers.length - 1]}` : null,
          toeic_part: part,
          passage_html: $passage.length ? $passage.html().trim() || null : null,
          audio_url: $ctx.find(D.audioSource).first().attr('src') || null,
          image_urls: $ctx
            .find(`${D.contextImage} img`)
            .toArray()
            .map((img) => imageSrc($, img))
            .filter(Boolean),
          transcript: isReading ? null : transcriptText,
          translation_vi: isReading ? transcriptText : null,
          questions
        });
      }
    });
  });

  const totalQuestions = groups.reduce((sum, g) => sum + g.questions.length, 0);
  if (totalQuestions === 0) throw createParseError('Không đọc được câu hỏi nào từ trang study4');

  const canonical = $('link[rel="canonical"]').attr('href') || '';
  const idMatch = canonical.match(/\/tests\/(\d+)\//);
  if (!idMatch) throw createParseError('Không xác định được ID đề study4 (thiếu link canonical /tests/<id>/)');

  const sourceUrl = canonical.replace(/\/results\/.*$/, '/');
  const title = collapseSpaces($('title').text())
    .replace(/^Đáp án chi tiết:\s*/i, '')
    .replace(/\s*-\s*STUDY4\s*$/i, '');

  return {
    feed: {
      source: 'study4',
      source_exam_id: `study4-${idMatch[1]}`,
      source_url: sourceUrl,
      title,
      exam_type: 'mock_toeic',
      // Đề full LR 200 câu = 120 phút; đề rút gọn tính theo tỉ lệ
      duration_minutes: totalQuestions >= 200 ? 120 : Math.max(5, Math.round((totalQuestions * 120) / 200)),
      groups
    },
    warnings
  };
};

module.exports = {
  parseStudy4Html,
  toText
};
