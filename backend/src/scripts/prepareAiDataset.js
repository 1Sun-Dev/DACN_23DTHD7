const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Nạp biến môi trường từ backend/.env trước khi khởi tạo pool
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { pool } = require('../config/db');

const DATASET_DIR = path.resolve(__dirname, '../../data/ai_dataset');
const RAW_DIR = path.join(DATASET_DIR, 'raw');

const INSTRUCTION_PROMPT =
  'Bạn là hệ thống AI chuyên biên soạn câu hỏi trắc nghiệm tiếng Anh. Hãy tạo 1 câu hỏi theo yêu cầu và chỉ trả về duy nhất định dạng JSON hợp lệ.';

const VALID_ANSWERS = new Set(['A', 'B', 'C', 'D']);

/**
 * Chuẩn hóa chuỗi: loại bỏ ký tự điều khiển (control characters) và gộp khoảng trắng thừa.
 */
const cleanText = (value) => {
  if (typeof value !== 'string') return '';
  return value
    // Loại bỏ control characters (ASCII 0x00-0x1F, 0x7F)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Chuẩn hóa cấu trúc options từ object {A,B,C,D} hoặc mảng [{option_label, option_text}].
 */
const normalizeOptions = (rawOptions) => {
  const result = {};

  if (Array.isArray(rawOptions)) {
    for (const opt of rawOptions) {
      const label = cleanText(String(opt.option_label || opt.label || '')).toUpperCase();
      const text = cleanText(String(opt.option_text || opt.text || ''));
      if (VALID_ANSWERS.has(label) && text) {
        result[label] = text;
      }
    }
    return result;
  }

  if (rawOptions && typeof rawOptions === 'object') {
    for (const label of ['A', 'B', 'C', 'D']) {
      if (rawOptions[label] !== undefined && rawOptions[label] !== null) {
        const text = cleanText(String(rawOptions[label]));
        if (text) {
          result[label] = text;
        }
      }
    }
  }

  return result;
};

/**
 * Trích xuất câu hỏi approved (multiple_choice) và 4 phương án từ MySQL.
 */
const fetchQuestionsFromMysql = async () => {
  const [questions] = await pool.query(`
    SELECT
      id,
      question_text,
      question_type,
      toeic_part,
      correct_answer,
      explanation_vi,
      cefr_level,
      topic
    FROM questions
    WHERE ai_review_status = 'approved'
      AND question_type = 'multiple_choice'
      -- Không đưa câu crawl từ nguồn ngoài vào dữ liệu train (study4 robots.txt: ai-train=no)
      AND origin <> 'crawler'
    ORDER BY id ASC
  `);

  if (questions.length === 0) return [];

  const questionIds = questions.map((q) => q.id);
  const placeholders = questionIds.map(() => '?').join(',');

  const [options] = await pool.query(
    `
      SELECT question_id, option_label, option_text
      FROM question_options
      WHERE question_id IN (${placeholders})
      ORDER BY question_id ASC, option_label ASC
    `,
    questionIds
  );

  const optionsMap = new Map();
  for (const opt of options) {
    if (!optionsMap.has(opt.question_id)) {
      optionsMap.set(opt.question_id, []);
    }
    optionsMap.get(opt.question_id).push(opt);
  }

  return questions.map((q) => ({
    source: 'mysql',
    question_text: q.question_text,
    toeic_part: q.toeic_part,
    cefr_level: q.cefr_level,
    topic: q.topic,
    options: optionsMap.get(q.id) || [],
    correct_answer: q.correct_answer,
    explanation_vi: q.explanation_vi
  }));
};

/**
 * Đọc và hợp nhất tất cả các file .jsonl trong backend/data/ai_dataset/raw/.
 */
const fetchQuestionsFromRawJsonl = () => {
  if (!fs.existsSync(RAW_DIR)) return [];

  const files = fs
    .readdirSync(RAW_DIR)
    .filter((file) => file.endsWith('.jsonl'))
    .sort();

  const records = [];
  for (const file of files) {
    const filePath = path.join(RAW_DIR, file);
    const lines = fs.readFileSync(filePath, 'utf-8').split('\n');

    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        const parsed = JSON.parse(trimmed);
        records.push({
          ...parsed,
          source: `raw/${file}:${idx + 1}`
        });
      } catch (err) {
        console.warn(`⚠️ [Raw JSONL] Bỏ qua dòng lỗi JSON (${file}:${idx + 1}): ${err.message}`);
      }
    });
  }

  return records;
};

/**
 * Làm sạch, kiểm duyệt và loại bỏ trùng lặp dữ liệu câu hỏi.
 */
const cleanAndValidateRecords = (rawRecords) => {
  const stats = {
    totalInput: rawRecords.length,
    rejectedShortOrEmptyText: 0,
    rejectedMissingExplanation: 0,
    rejectedInvalidOptions: 0,
    rejectedInvalidCorrectAnswer: 0,
    rejectedDuplicate: 0,
    validCount: 0
  };

  const seenQuestions = new Set();
  const validRecords = [];

  for (const item of rawRecords) {
    const questionText = cleanText(item.question_text);
    if (!questionText || questionText.length < 10) {
      stats.rejectedShortOrEmptyText += 1;
      continue;
    }

    const explanationVi = cleanText(item.explanation_vi);
    if (!explanationVi) {
      stats.rejectedMissingExplanation += 1;
      continue;
    }

    const options = normalizeOptions(item.options);
    const hasAllFourOptions = ['A', 'B', 'C', 'D'].every(
      (key) => typeof options[key] === 'string' && options[key].length > 0
    );
    if (!hasAllFourOptions) {
      stats.rejectedInvalidOptions += 1;
      continue;
    }

    const correctAnswer = cleanText(String(item.correct_answer || '')).toUpperCase();
    if (!VALID_ANSWERS.has(correctAnswer)) {
      stats.rejectedInvalidCorrectAnswer += 1;
      continue;
    }

    const dedupKey = questionText.toLowerCase();
    if (seenQuestions.has(dedupKey)) {
      stats.rejectedDuplicate += 1;
      continue;
    }
    seenQuestions.add(dedupKey);

    const toeicPart = cleanText(item.toeic_part) || 'Part5';
    const cefrLevel = cleanText(item.cefr_level) || 'B1';
    const topic = cleanText(item.topic) || 'Ngữ pháp & Từ vựng TOEIC';

    validRecords.push({
      question_text: questionText,
      toeic_part: toeicPart,
      cefr_level: cefrLevel,
      topic,
      options: {
        A: options.A,
        B: options.B,
        C: options.C,
        D: options.D
      },
      correct_answer: correctAnswer,
      explanation_vi: explanationVi
    });
  }

  stats.validCount = validRecords.length;
  return { validRecords, stats };
};

/**
 * Chuyển đổi bản ghi đã làm sạch sang định dạng Instruction JSONL chuẩn Qwen-2.5.
 */
const toQwenInstructionRow = (record) => {
  const inputPrompt = `Dạng bài: Trắc nghiệm điền vào chỗ trống (${record.toeic_part}) | Chủ đề: ${record.topic} | Trình độ: ${record.cefr_level}`;

  return {
    instruction: INSTRUCTION_PROMPT,
    input: inputPrompt,
    output: JSON.stringify(record)
  };
};

/**
 * Xáo trộn mảng theo thuật toán Fisher-Yates (dùng seed cố định hoặc ngẫu nhiên trước khi tách train/val).
 */
const shuffleArray = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const writeJsonlFile = (filePath, rows) => {
  const content = rows.map((row) => JSON.stringify(row)).join('\n') + (rows.length > 0 ? '\n' : '');
  fs.writeFileSync(filePath, content, 'utf-8');
};

const runPrepareAiDataset = async () => {
  fs.mkdirSync(RAW_DIR, { recursive: true });

  console.log('===========================================================');
  console.log('🤖 [Prepare AI Dataset] Bắt đầu trích xuất & tiền xử lý dữ liệu');
  console.log('===========================================================');

  try {
    // 1. Trích xuất từ MySQL & gộp nguồn ngoài (.jsonl)
    const mysqlRecords = await fetchQuestionsFromMysql();
    const rawJsonlRecords = fetchQuestionsFromRawJsonl();

    console.log(`📥 Số câu hỏi trích xuất từ MySQL: ${mysqlRecords.length}`);
    console.log(`📥 Số câu hỏi đọc từ thư mục raw/: ${rawJsonlRecords.length}`);

    const mergedRecords = [...mysqlRecords, ...rawJsonlRecords];

    // 2. Làm sạch, kiểm duyệt và loại trùng lặp
    const { validRecords, stats } = cleanAndValidateRecords(mergedRecords);

    // 3. Chuyển đổi sang định dạng Qwen-2.5 Instruction JSONL
    const instructionRows = validRecords.map(toQwenInstructionRow);
    const shuffledRows = shuffleArray(instructionRows);

    const allPath = path.join(DATASET_DIR, 'dataset_all.jsonl');
    const trainPath = path.join(DATASET_DIR, 'train.jsonl');
    const valPath = path.join(DATASET_DIR, 'val.jsonl');
    const testPath = path.join(DATASET_DIR, 'test.jsonl');

    writeJsonlFile(allPath, instructionRows);

    // Tách Train (80%) / Val (10%) / Test (10%)
    const total = shuffledRows.length;
    const valCount = total >= 3 ? Math.max(1, Math.round(total * 0.1)) : 0;
    const testCount = total >= 3 ? Math.max(1, Math.round(total * 0.1)) : 0;
    const valRows = shuffledRows.slice(0, valCount);
    const testRows = shuffledRows.slice(valCount, valCount + testCount);
    const trainRows = shuffledRows.slice(valCount + testCount);

    writeJsonlFile(trainPath, trainRows);
    writeJsonlFile(valPath, valRows);
    writeJsonlFile(testPath, testRows);

    console.log('\n📊 [Thống kê làm sạch dữ liệu]');
    console.log(`   - Tổng bản ghi đầu vào:             ${stats.totalInput}`);
    console.log(`   - Loại (question_text < 10 ký tự):  ${stats.rejectedShortOrEmptyText}`);
    console.log(`   - Loại (thiếu explanation_vi):      ${stats.rejectedMissingExplanation}`);
    console.log(`   - Loại (không đủ 4 đáp án A/B/C/D): ${stats.rejectedInvalidOptions}`);
    console.log(`   - Loại (correct_answer không hợp lệ): ${stats.rejectedInvalidCorrectAnswer}`);
    console.log(`   - Loại (trùng lặp question_text):   ${stats.rejectedDuplicate}`);
    console.log(`   ✅ Hợp lệ (sau làm sạch):           ${stats.validCount}`);

    console.log('\n💾 [Xuất file JSONL]');
    console.log(`   - Toàn bộ (${instructionRows.length} dòng): ${allPath}`);
    console.log(`   - Train   (${trainRows.length} dòng): ${trainPath}`);
    console.log(`   - Val     (${valRows.length} dòng): ${valPath}`);
    console.log(`   - Test    (${testRows.length} dòng): ${testPath}`);
    console.log('===========================================================');
  } catch (err) {
    console.error('❌ [Prepare AI Dataset] Lỗi:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
    console.log('🔒 Đã đóng kết nối pool MySQL.');
  }
};

runPrepareAiDataset();
