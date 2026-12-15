/**
 * Tính lại điểm đã lưu (exam_attempts.score) của các lượt thi đề mock_toeic theo cách tính mới
 * (src/utils/toeicScore.js: Listening 5–495 + Reading 5–495).
 *
 * Dùng DB theo biến môi trường / backend/.env – kiểm tra kỹ DB_HOST trước khi chạy.
 *   node src/scripts/recalcToeicScores.js            # chỉ xem trước, không ghi
 *   node src/scripts/recalcToeicScores.js --apply    # ghi vào CSDL
 */
require('dotenv').config({ quiet: true });
const { pool } = require('../config/db');
const { computeToeicScore } = require('../utils/toeicScore');

const apply = process.argv.includes('--apply');

(async () => {
  console.log(`DB: ${process.env.DB_HOST}/${process.env.DB_NAME} – chế độ: ${apply ? 'GHI' : 'xem trước'}`);

  const [attempts] = await pool.query(
    `SELECT ea.id, ea.exam_id, ea.score
     FROM exam_attempts ea JOIN exams e ON e.id = ea.exam_id
     WHERE e.exam_type = 'mock_toeic' AND ea.status IN ('submitted', 'timeout')
     ORDER BY ea.id`
  );

  let changed = 0;
  for (const a of attempts) {
    // Mọi câu của đề; câu không có bản ghi trả lời = sai
    const [rows] = await pool.query(
      `SELECT q.toeic_part, COALESCE(eaa.is_correct, 0) AS is_correct
       FROM exam_questions eq
       JOIN questions q ON q.id = eq.question_id
       LEFT JOIN exam_attempt_answers eaa ON eaa.question_id = q.id AND eaa.attempt_id = ?
       WHERE eq.exam_id = ?`,
      [a.id, a.exam_id]
    );
    if (rows.length === 0) continue;

    const { score } = computeToeicScore(rows.map((r) => ({ toeic_part: r.toeic_part, isCorrect: Boolean(r.is_correct) })));
    if (Number(a.score) === score) continue;

    changed += 1;
    console.log(`  lượt #${a.id} (đề #${a.exam_id}): ${Number(a.score)} -> ${score}`);
    if (apply) await pool.query('UPDATE exam_attempts SET score = ? WHERE id = ?', [score, a.id]);
  }

  console.log(`\n${attempts.length} lượt TOEIC, ${changed} lượt ${apply ? 'đã cập nhật' : 'sẽ đổi điểm'}.`);
  await pool.end();
})().catch(async (err) => {
  console.error('Lỗi:', err.message);
  await pool.end().catch(() => {});
  process.exit(1);
});
