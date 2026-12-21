/**
 * examSyncModel giả trong bộ nhớ: nạp bằng `node -r` hoặc require trước service để không ghi DB thật.
 * Chống trùng theo source_exam_id + checksum giống DB.
 */
const examSyncModel = require('../../src/models/examSyncModel');

const store = { exams: new Map(), logs: [], nextId: 1000 };

Object.assign(examSyncModel, {
  async findExistingSourceIds(ids) {
    return ids.filter((id) => store.exams.has(id)).map((id) => store.exams.get(id));
  },
  async markSourceChanged(id, checksum) {
    for (const e of store.exams.values()) if (e.id === id) e.changed = checksum;
  },
  async saveSyncedExam(exam, checksum) {
    const id = store.nextId++;
    store.exams.set(exam.source_exam_id, { id, checksum_hash: checksum });
    return { examId: id, totalQuestions: 1, totalGroups: 1 };
  },
  async createSyncLog(log) {
    store.logs.push(log);
    return store.logs.length;
  }
});

module.exports = store;
