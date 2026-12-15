/**
 * Tiện ích hiển thị đề thi TOEIC dùng chung cho phòng thi, trang kết quả và trang xem trước đề đồng bộ.
 * Câu hỏi từ backend: { id, toeic_part, question_number, question_text, audio_url, image_url,
 *   options: [{ option_label, option_text, is_correct? }], group: { passage_html, audio_url, image_urls,
 *   transcript?, translation_vi? } | null }
 */

export const TOEIC_PART_LABELS = {
  1: 'Part 1 – Photographs (Mô tả hình ảnh)',
  2: 'Part 2 – Question-Response (Hỏi & Đáp)',
  3: 'Part 3 – Conversations (Đoạn hội thoại)',
  4: 'Part 4 – Talks (Bài nói ngắn)',
  5: 'Part 5 – Incomplete Sentences (Điền vào câu)',
  6: 'Part 6 – Text Completion (Điền vào đoạn văn)',
  7: 'Part 7 – Reading Comprehension (Đọc hiểu)'
};

/** toeic_part trong CSDL là 'Part1'…'Part7' hoặc 'General' -> 1…7, 0 nếu không thuộc Part nào */
export const partNumber = (value) => {
  const n = Number(String(value ?? '').replace(/\D/g, ''));
  return n >= 1 && n <= 7 ? n : 0;
};

export const partLabel = (part) => {
  const n = partNumber(part);
  return TOEIC_PART_LABELS[n] || 'Câu hỏi chung';
};

/** Nhãn phương án: backend dùng option_label, dữ liệu cũ có thể là option_key */
export const optionKey = (opt) => String(opt?.option_label ?? opt?.option_key ?? '').trim().toUpperCase();

/** Số câu hiển thị: question_number của đề gốc (TOEIC 1–200) nếu có, không thì thứ tự trong đề */
export const displayNumber = (question, index) => question?.question_number || index + 1;

/** Part 1/2: phương án không có chữ (nghe từ audio) – chỉ hiện chữ cái */
export const isListeningOnlyOption = (opt) => !String(opt?.option_text || '').trim();

const groupHasSharedContent = (group) =>
  Boolean(
    group &&
      (group.passage_html || group.audio_url || (group.image_urls && group.image_urls.length) || group.transcript || group.translation_vi)
  );

/**
 * Gom các câu liên tiếp cùng group_id thành 1 "khối" để hiển thị đoạn văn/audio/ảnh một lần.
 * @returns {Array<{ key: string, part: number, group: object|null, items: Array<{ question: object, index: number }> }>}
 */
export const buildQuestionBlocks = (questions = []) => {
  const blocks = [];
  questions.forEach((question, index) => {
    const last = blocks[blocks.length - 1];
    const groupId = question.group_id || question.group?.id || null;
    if (groupId && last && last.groupId === groupId) {
      last.items.push({ question, index });
      return;
    }
    blocks.push({
      key: groupId ? `g-${groupId}-${index}` : `q-${question.id ?? index}`,
      groupId,
      part: partNumber(question.toeic_part),
      group: groupHasSharedContent(question.group) ? question.group : null,
      items: [{ question, index }]
    });
  });
  return blocks;
};

/** Đếm số câu theo Part: { 1: 6, 2: 25, ... } */
export const countByPart = (questions = []) =>
  questions.reduce((acc, q) => {
    const part = partNumber(q.toeic_part);
    acc[part] = (acc[part] || 0) + 1;
    return acc;
  }, {});

/** Khối có đoạn văn hoặc ảnh dùng chung thì hiển thị 2 cột (đề bên trái, câu hỏi bên phải) */
export const isTwoColumnBlock = (block) =>
  Boolean(block?.group && (block.group.passage_html || (block.group.image_urls && block.group.image_urls.length)));
