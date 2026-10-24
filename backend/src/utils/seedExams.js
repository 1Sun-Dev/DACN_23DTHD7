const { pool } = require('../config/db');

/**
 * Seed dữ liệu câu hỏi mẫu chuẩn TOEIC / Placement Test và các bộ đề thi mẫu
 */
const seedQuestionsAndExams = async () => {
  const [qCount] = await pool.query('SELECT COUNT(*) as total FROM questions');
  if (qCount[0].total > 0) {
    console.log(`ℹ️ [Seed] Đã có ${qCount[0].total} câu hỏi trong CSDL, bỏ qua tạo câu hỏi.`);
    return;
  }

  console.log('🌱 [Seed] Bắt đầu khởi tạo câu hỏi mẫu TOEIC & Đề thi thử...');

  const sampleQuestions = [
    {
      question_text: 'The marketing team has developed a new strategy to _______ customer engagement across digital platforms.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'A',
      explanation_vi: 'Sau cấu trúc "to + V-infinitive" chỉ mục đích, ta cần một động từ nguyên mẫu. "promote" (v): thúc đẩy.',
      options: [
        { label: 'A', text: 'promote', isCorrect: true },
        { label: 'B', text: 'promoting', isCorrect: false },
        { label: 'C', text: 'promotion', isCorrect: false },
        { label: 'D', text: 'promoter', isCorrect: false }
      ]
    },
    {
      question_text: 'Ms. Henderson will deliver the keynote address _______ the annual technology summit begins tomorrow.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'B',
      explanation_vi: '"when" là liên từ chỉ thời gian phù hợp với ngữ cảnh: Cô Henderson sẽ phát biểu khi hội nghị bắt đầu vào ngày mai.',
      options: [
        { label: 'A', text: 'during', isCorrect: false },
        { label: 'B', text: 'when', isCorrect: true },
        { label: 'C', text: 'despite', isCorrect: false },
        { label: 'D', text: 'between', isCorrect: false }
      ]
    },
    {
      question_text: 'All employees are required to submit their travel expense reports _______ the end of the month.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'C',
      explanation_vi: '"before + mốc thời gian": trước thời điểm nào đó. Tất cả nhân viên phải nộp báo cáo chi phí trước cuối tháng.',
      options: [
        { label: 'A', text: 'into', isCorrect: false },
        { label: 'B', text: 'among', isCorrect: false },
        { label: 'C', text: 'before', isCorrect: true },
        { label: 'D', text: 'over', isCorrect: false }
      ]
    },
    {
      question_text: 'The newly installed solar panels have _______ reduced the factory’s electricity expenditure.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'D',
      explanation_vi: 'Vị trí giữa trợ động từ "have" và quá khứ phân từ "reduced" cần một phó từ (trạng từ) bổ nghĩa. "significantly" (adv): một cách đáng kể.',
      options: [
        { label: 'A', text: 'significant', isCorrect: false },
        { label: 'B', text: 'significance', isCorrect: false },
        { label: 'C', text: 'signify', isCorrect: false },
        { label: 'D', text: 'significantly', isCorrect: true }
      ]
    },
    {
      question_text: 'If the client _______ by Friday, the production schedule will proceed as planned.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'A',
      explanation_vi: 'Câu điều kiện loại 1 (If + hiện tại đơn, tương lai đơn). Chủ ngữ "the client" số ít nên động từ chia là "approves".',
      options: [
        { label: 'A', text: 'approves', isCorrect: true },
        { label: 'B', text: 'approved', isCorrect: false },
        { label: 'C', text: 'approving', isCorrect: false },
        { label: 'D', text: 'have approved', isCorrect: false }
      ]
    },
    {
      question_text: 'Mr. Tanaka requested that all project files be kept _______ to protect client privacy.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'B',
      explanation_vi: 'Cấu trúc "keep + O + adj": giữ cái gì ở trạng thái như thế nào. "confidential" (adj): bảo mật, bí mật.',
      options: [
        { label: 'A', text: 'confidentially', isCorrect: false },
        { label: 'B', text: 'confidential', isCorrect: true },
        { label: 'C', text: 'confide', isCorrect: false },
        { label: 'D', text: 'confidentiality', isCorrect: false }
      ]
    },
    {
      question_text: 'The flight was delayed _______ severe turbulence over the Rocky Mountains.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'C',
      explanation_vi: '"due to + Noun phrase": bởi vì/do cái gì. "severe turbulence" là cụm danh từ.',
      options: [
        { label: 'A', text: 'although', isCorrect: false },
        { label: 'B', text: 'even though', isCorrect: false },
        { label: 'C', text: 'due to', isCorrect: true },
        { label: 'D', text: 'in order that', isCorrect: false }
      ]
    },
    {
      question_text: 'Neither the department manager _______ the team supervisors were aware of the sudden policy change.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'A',
      explanation_vi: 'Cặp liên từ tương quan chuẩn: "neither ... nor" (cả hai đều không).',
      options: [
        { label: 'A', text: 'nor', isCorrect: true },
        { label: 'B', text: 'or', isCorrect: false },
        { label: 'C', text: 'and', isCorrect: false },
        { label: 'D', text: 'also', isCorrect: false }
      ]
    },
    {
      question_text: 'Our customer support representative will answer _______ questions you may have regarding warranty terms.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'D',
      explanation_vi: '"any" thường dùng trong câu khẳng định mang nghĩa "bất kỳ câu hỏi nào bạn có".',
      options: [
        { label: 'A', text: 'every', isCorrect: false },
        { label: 'B', text: 'much', isCorrect: false },
        { label: 'C', text: 'almost', isCorrect: false },
        { label: 'D', text: 'any', isCorrect: true }
      ]
    },
    {
      question_text: 'The architectural design of the new library is very _______ to the municipal hall in Frankfurt.',
      question_type: 'multiple_choice',
      toeic_part: 'Part5',
      correct_answer: 'B',
      explanation_vi: 'Cụm từ cố định: "be similar to" mang nghĩa tương đồng/giống với cái gì.',
      options: [
        { label: 'A', text: 'same', isCorrect: false },
        { label: 'B', text: 'similar', isCorrect: true },
        { label: 'C', text: 'identical', isCorrect: false },
        { label: 'D', text: 'equal', isCorrect: false }
      ]
    }
  ];

  const questionIds = [];
  for (const q of sampleQuestions) {
    const [res] = await pool.query(
      `INSERT INTO questions (question_text, question_type, toeic_part, correct_answer, explanation_vi, is_ai_generated)
       VALUES (?, ?, ?, ?, ?, 0)`,
      [q.question_text, q.question_type, q.toeic_part, q.correct_answer, q.explanation_vi]
    );

    const qId = res.insertId;
    questionIds.push(qId);

    const optionValues = q.options.map((opt) => [qId, opt.label, opt.text, opt.isCorrect ? 1 : 0]);
    await pool.query(
      'INSERT INTO question_options (question_id, option_label, option_text, is_correct) VALUES ?',
      [optionValues]
    );
  }

  console.log(`✅ [Seed] Đã tạo thành công ${questionIds.length} câu hỏi mẫu.`);

  // Tạo 2 đề thi mẫu: 1 Placement Test và 1 Mock TOEIC
  const [exam1] = await pool.query(
    `INSERT INTO exams (title, description, exam_type, duration_minutes, total_questions, passing_score, is_published)
     VALUES (?, ?, 'placement_test', 15, ?, 50.00, 1)`,
    [
      'Bài Kiểm Tra Trình Độ Đầu Vào (CEFR Placement Test)',
      'Bài kiểm tra nhanh 10 câu trắc nghiệm ngữ pháp & từ vựng giúp hệ thống định vị chính xác trình độ hiện tại của bạn từ A1 đến C2 và đề xuất lộ trình khóa học phù hợp nhất.',
      questionIds.length
    ]
  );

  const exam1Id = exam1.insertId;
  const exam1Values = questionIds.map((qId, idx) => [exam1Id, qId, idx + 1]);
  await pool.query(
    'INSERT INTO exam_questions (exam_id, question_id, order_index) VALUES ?',
    [exam1Values]
  );

  const [exam2] = await pool.query(
    `INSERT INTO exams (title, description, exam_type, duration_minutes, total_questions, passing_score, is_published)
     VALUES (?, ?, 'mock_toeic', 20, ?, 500.00, 1)`,
    [
      'Đề Thi Thử TOEIC Mini Test - Part 5 Reading',
      'Đề thi thử định dạng chuẩn TOEIC Reading Part 5 kiểm tra kiến thức từ loại, thì động từ, cấu trúc câu và từ vựng trọng điểm trong môi trường công sở quốc tế.',
      questionIds.length
    ]
  );

  const exam2Id = exam2.insertId;
  const exam2Values = questionIds.map((qId, idx) => [exam2Id, qId, idx + 1]);
  await pool.query(
    'INSERT INTO exam_questions (exam_id, question_id, order_index) VALUES ?',
    [exam2Values]
  );

  console.log(`✅ [Seed] Đã tạo thành công 2 đề thi mẫu: ID #${exam1Id} và ID #${exam2Id}.`);
};

module.exports = seedQuestionsAndExams;

if (require.main === module) {
  seedQuestionsAndExams()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
