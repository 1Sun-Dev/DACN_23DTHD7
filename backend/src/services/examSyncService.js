const crypto = require('crypto');
const axios = require('axios');
const examSyncModel = require('../models/examSyncModel');

const DEFAULT_EXAM_SOURCE_URL = 'http://localhost:5000/api/mock-remote/exams';

/**
 * Tạo mã băm SHA-256 cho nội dung bộ đề để phát hiện trùng lặp hoặc thay đổi.
 */
const computeExamChecksum = (exam) => {
  const normalizedPayload = {
    title: exam.title || '',
    description: exam.description || '',
    exam_type: exam.exam_type || 'mock_toeic',
    duration_minutes: Number(exam.duration_minutes) || 60,
    questions: Array.isArray(exam.questions) ? exam.questions : []
  };

  return crypto
    .createHash('sha256')
    .update(JSON.stringify(normalizedPayload))
    .digest('hex');
};

/**
 * Trích xuất tên nguồn ngắn gọn từ URL để lưu vào exam_sync_logs.
 */
const extractSourceName = (url) => {
  try {
    const parsed = new URL(url);
    return parsed.hostname || 'remote-exam-source';
  } catch {
    return 'remote-exam-source';
  }
};

const examSyncService = {
  /**
   * Kiểm tra nguồn đề thi từ xa và tự động tải các đề thi mới vào CSDL.
   * @param {string} [sourceUrl]
   * @returns {Promise<Object>}
   */
  async checkAndSyncExams(sourceUrl) {
    const startTime = Date.now();
    const targetUrl = sourceUrl || process.env.EXAM_SOURCE_URL || DEFAULT_EXAM_SOURCE_URL;
    const sourceName = extractSourceName(targetUrl);

    try {
      const response = await axios.get(targetUrl, { timeout: 10000 });
      const rawData = response.data;
      const remoteExams = Array.isArray(rawData)
        ? rawData
        : Array.isArray(rawData?.exams)
          ? rawData.exams
          : Array.isArray(rawData?.data)
            ? rawData.data
            : null;

      if (!remoteExams) {
        throw new Error('Định dạng dữ liệu từ nguồn đề thi không hợp lệ (không phải mảng đề thi)');
      }

      if (remoteExams.length === 0) {
        const executionTimeMs = Date.now() - startTime;
        await examSyncModel.createSyncLog({
          source_name: sourceName,
          status: 'NO_UPDATE',
          new_exams_count: 0,
          latest_remote_id: null,
          execution_time_ms: executionTimeMs
        });

        return {
          status: 'NO_UPDATE',
          sourceUrl: targetUrl,
          newExamsCount: 0,
          syncedExams: [],
          executionTimeMs
        };
      }

      const sourceIds = remoteExams
        .map((exam) => exam.source_exam_id)
        .filter((id) => typeof id === 'string' && id.trim().length > 0);

      const existingRows = await examSyncModel.findExistingSourceIds(sourceIds);
      const existingMap = new Map(
        existingRows.map((row) => [row.source_exam_id, row.checksum_hash])
      );

      const examsWithChecksum = remoteExams.map((exam) => ({
        ...exam,
        checksum_hash: computeExamChecksum(exam)
      }));

      // Lọc các đề thi chưa từng tồn tại trong hệ thống
      const newExams = examsWithChecksum.filter(
        (exam) =>
          exam.source_exam_id &&
          !existingMap.has(exam.source_exam_id)
      );

      const latestRemoteId =
        remoteExams[remoteExams.length - 1]?.source_exam_id || null;

      if (newExams.length === 0) {
        const executionTimeMs = Date.now() - startTime;
        await examSyncModel.createSyncLog({
          source_name: sourceName,
          status: 'NO_UPDATE',
          new_exams_count: 0,
          latest_remote_id: latestRemoteId,
          execution_time_ms: executionTimeMs
        });

        return {
          status: 'NO_UPDATE',
          sourceUrl: targetUrl,
          newExamsCount: 0,
          syncedExams: [],
          executionTimeMs
        };
      }

      const syncedExams = [];
      for (const exam of newExams) {
        const questions = Array.isArray(exam.questions) ? exam.questions : [];
        const saved = await examSyncModel.saveSyncedExamWithQuestions(
          {
            source_exam_id: exam.source_exam_id,
            checksum_hash: exam.checksum_hash,
            source_url: exam.source_url || targetUrl,
            title: exam.title,
            description: exam.description,
            exam_type: exam.exam_type || 'mock_toeic',
            duration_minutes: exam.duration_minutes || 60
          },
          questions
        );

        syncedExams.push({
          examId: saved.examId,
          sourceExamId: exam.source_exam_id,
          title: exam.title,
          totalQuestions: saved.totalQuestions
        });
      }

      const executionTimeMs = Date.now() - startTime;
      await examSyncModel.createSyncLog({
        source_name: sourceName,
        status: 'DOWNLOADED',
        new_exams_count: syncedExams.length,
        latest_remote_id: latestRemoteId,
        execution_time_ms: executionTimeMs
      });

      return {
        status: 'DOWNLOADED',
        sourceUrl: targetUrl,
        newExamsCount: syncedExams.length,
        syncedExams,
        executionTimeMs
      };
    } catch (err) {
      const executionTimeMs = Date.now() - startTime;
      try {
        await examSyncModel.createSyncLog({
          source_name: sourceName,
          status: 'FAILED',
          new_exams_count: 0,
          latest_remote_id: null,
          error_message: err.message,
          execution_time_ms: executionTimeMs
        });
      } catch (logErr) {
        console.error('❌ [ExamSync] Không thể ghi log lỗi đồng bộ:', logErr.message);
      }

      return {
        status: 'FAILED',
        sourceUrl: targetUrl,
        newExamsCount: 0,
        syncedExams: [],
        error: err.message,
        executionTimeMs
      };
    }
  },

  /**
   * Lấy lịch sử đồng bộ đề thi.
   * @param {number} limit
   */
  async getSyncLogs(limit = 20) {
    return examSyncModel.getSyncLogs(limit);
  }
};

module.exports = examSyncService;
