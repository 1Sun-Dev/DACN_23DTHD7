const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const IMPORT_DIR = path.resolve(__dirname, '../../data/ai_dataset/import');
const RAW_DIR = path.resolve(__dirname, '../../data/ai_dataset/raw');
const DEFAULT_INPUT_FILE = path.join(IMPORT_DIR, 'questions_source.xlsx');
const OUTPUT_FILE = path.join(RAW_DIR, 'imported_dataset.jsonl');

const VALID_ANSWERS = new Set(['A', 'B', 'C', 'D']);
const VALID_CEFR = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const VALID_TOEIC_PARTS = new Set([
  'Part1',
  'Part2',
  'Part3',
  'Part4',
  'Part5',
  'Part6',
  'Part7',
  'General'
]);

const cleanText = (value) => {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Xác định file đầu vào (.xlsx hoặc .csv).
 */
const resolveInputFile = () => {
  const customPath = process.argv[2] || process.env.IMPORT_FILE;
  if (customPath) {
    return path.resolve(customPath);
  }

  if (fs.existsSync(DEFAULT_INPUT_FILE)) {
    return DEFAULT_INPUT_FILE;
  }

  const csvFallback = path.join(IMPORT_DIR, 'questions_source.csv');
  if (fs.existsSync(csvFallback)) {
    return csvFallback;
  }

  return DEFAULT_INPUT_FILE;
};

const runImport = () => {
  fs.mkdirSync(IMPORT_DIR, { recursive: true });
  fs.mkdirSync(RAW_DIR, { recursive: true });

  const inputFile = resolveInputFile();
  if (!fs.existsSync(inputFile)) {
    console.error(`❌ Không tìm thấy file nguồn: ${inputFile}`);
    console.error(
      '👉 Vui lòng đặt file Excel/CSV tại backend/data/ai_dataset/import/questions_source.xlsx'
    );
    process.exit(1);
  }

  console.log('===========================================================');
  console.log('📥 [Import External Dataset] Đọc dữ liệu offline từ Excel/CSV');
  console.log(`   - File nguồn : ${inputFile}`);
  console.log(`   - File đích  : ${OUTPUT_FILE}`);
  console.log('===========================================================');

  const workbook = XLSX.readFile(inputFile);
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    console.error('❌ File không có sheet dữ liệu nào.');
    process.exit(1);
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  let skippedMissingQuestion = 0;
  let skippedMissingOptions = 0;
  let skippedInvalidAnswer = 0;
  const validRecords = [];

  for (const row of rows) {
    const questionText = cleanText(row.question_text);
    if (!questionText) {
      skippedMissingQuestion += 1;
      continue;
    }

    const optionA = cleanText(row.option_a);
    const optionB = cleanText(row.option_b);
    const optionC = cleanText(row.option_c);
    const optionD = cleanText(row.option_d);

    if (!optionA || !optionB || !optionC || !optionD) {
      skippedMissingOptions += 1;
      continue;
    }

    const correctAnswer = cleanText(row.correct_answer).toUpperCase();
    if (!VALID_ANSWERS.has(correctAnswer)) {
      skippedInvalidAnswer += 1;
      continue;
    }

    const rawTopic = cleanText(row.topic);
    const topic = rawTopic || 'Ngữ pháp & Từ vựng TOEIC';

    const rawCefr = cleanText(row.cefr_level).toUpperCase();
    const cefrLevel = VALID_CEFR.has(rawCefr) ? rawCefr : 'B1';

    const rawPart = cleanText(row.toeic_part);
    const toeicPart = VALID_TOEIC_PARTS.has(rawPart) ? rawPart : 'Part5';

    const explanationVi = cleanText(row.explanation_vi);

    validRecords.push({
      question_text: questionText,
      toeic_part: toeicPart,
      cefr_level: cefrLevel,
      topic,
      options: {
        A: optionA,
        B: optionB,
        C: optionC,
        D: optionD
      },
      correct_answer: correctAnswer,
      explanation_vi: explanationVi
    });
  }

  const jsonlContent =
    validRecords.map((record) => JSON.stringify(record)).join('\n') +
    (validRecords.length > 0 ? '\n' : '');

  fs.writeFileSync(OUTPUT_FILE, jsonlContent, 'utf-8');

  const totalSkipped =
    skippedMissingQuestion + skippedMissingOptions + skippedInvalidAnswer;

  console.log('\n📊 [Thống kê Import Offline]');
  console.log(`   - Tổng số dòng đọc được       : ${rows.length}`);
  console.log(`   - Loại (thiếu question_text)  : ${skippedMissingQuestion}`);
  console.log(`   - Loại (thiếu đáp án A/B/C/D) : ${skippedMissingOptions}`);
  console.log(`   - Loại (correct_answer lỗi)   : ${skippedInvalidAnswer}`);
  console.log(`   - Tổng số dòng bị loại        : ${totalSkipped}`);
  console.log(`   ✅ Hợp lệ đã xuất JSONL       : ${validRecords.length}`);
  console.log('\n👉 Bước tiếp theo: chạy `node src/scripts/prepareAiDataset.js` để chia lại train/val/test.');
  console.log('===========================================================');
};

runImport();
