/**
 * Quy đổi điểm TOEIC Listening & Reading.
 * - Listening = Part 1–4, Reading = Part 5–7; mỗi phần 5–495 điểm, bội số của 5.
 * - Tổng = Listening + Reading (10–990). Đề chỉ có 1 phần -> tổng là điểm phần đó (tối đa 495).
 * Quy đổi tuyến tính theo tỉ lệ câu đúng (bảng quy đổi chính thức khác nhau theo từng đề, không công bố).
 */

const LISTENING_PARTS = new Set(['Part1', 'Part2', 'Part3', 'Part4']);
const READING_PARTS = new Set(['Part5', 'Part6', 'Part7']);
const SECTION_MIN = 5;
const SECTION_MAX = 495;

/** Điểm 1 phần: 0 câu đúng -> 5, đúng hết -> 495, làm tròn bước 5 */
const sectionScore = (correct, total) => {
  if (!total) return null;
  const steps = (SECTION_MAX - SECTION_MIN) / 5; // 98 bước
  return SECTION_MIN + Math.round((correct / total) * steps) * 5;
};

/**
 * @param {Array<{ toeic_part: string, isCorrect: boolean }>} graded
 * @returns {{ score: number, maxScore: number, listening: object|null, reading: object|null }}
 */
const computeToeicScore = (graded = []) => {
  const tally = { listening: { correct: 0, total: 0 }, reading: { correct: 0, total: 0 } };
  for (const item of graded) {
    const part = String(item.toeic_part || '');
    const key = LISTENING_PARTS.has(part) ? 'listening' : READING_PARTS.has(part) ? 'reading' : null;
    if (!key) continue;
    tally[key].total += 1;
    if (item.isCorrect) tally[key].correct += 1;
  }

  // Câu 'General' (không thuộc Part nào) -> tính vào phần Reading để không bị bỏ sót
  const generalItems = graded.filter((g) => !LISTENING_PARTS.has(g.toeic_part) && !READING_PARTS.has(g.toeic_part));
  tally.reading.total += generalItems.length;
  tally.reading.correct += generalItems.filter((g) => g.isCorrect).length;

  const section = (t) => (t.total ? { ...t, score: sectionScore(t.correct, t.total) } : null);
  const listening = section(tally.listening);
  const reading = section(tally.reading);
  const parts = [listening, reading].filter(Boolean);

  return {
    score: parts.reduce((s, p) => s + p.score, 0),
    maxScore: parts.length * SECTION_MAX,
    listening,
    reading
  };
};

module.exports = { computeToeicScore, sectionScore, LISTENING_PARTS, READING_PARTS };
