const fs = require('fs/promises');
const path = require('path');
const axios = require('axios');
const examSyncModel = require('../models/examSyncModel');
const { validateExamFeed, computeExamChecksum } = require('../utils/examFeedValidator');
const { parseStudy4Html } = require('../crawlers/study4/study4Parser');

// Không cấu hình EXAM_SOURCE_URL -> đọc thẳng feed mẫu trong mã nguồn (không gọi HTTP tới chính
// server: trên Render cổng không phải 5000 nên gọi localhost:5000 sẽ ECONNREFUSED)
const BUILTIN_FEED_PATH = path.join(__dirname, '../mocks/remoteExamsFeed.json');
const BUILTIN_SOURCE = 'builtin:mock-remote';

const loadFeedData = async (targetUrl) => {
  if (targetUrl === BUILTIN_SOURCE) {
    return JSON.parse(await fs.readFile(BUILTIN_FEED_PATH, 'utf-8'));
  }
  const response = await axios.get(targetUrl, { timeout: 15000 });
  return response.data;
};
const MAX_EXAMS_PER_IMPORT = 20;
const MAX_DROPPED_IN_LOG = 50;

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const hostnameOf = (url) => {
  try {
    return new URL(url).hostname || null;
  } catch {
    return null;
  }
};

/**
 * Chấp nhận: mảng đề | { exams: [] } | { data: [] } | 1 đề đơn lẻ.
 */
const extractFeedList = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.exams)) return raw.exams;
  if (Array.isArray(raw?.data)) return raw.data;
  if (raw && typeof raw === 'object' && (raw.source_exam_id || raw.groups || raw.questions)) return [raw];
  return null;
};

/**
 * Trạng thái tổng của 1 lượt từ kết quả từng đề.
 */
const summarizeStatus = (results) => {
  const count = (outcome) => results.filter((r) => r.outcome === outcome).length;
  const downloaded = count('DOWNLOADED');
  const failed = count('FAILED');
  const changed = count('CHANGED');
  const anyDropped = results.some((r) => r.outcome === 'DOWNLOADED' && r.stats.droppedQuestions > 0);

  if (downloaded > 0) return failed > 0 || anyDropped ? 'PARTIAL' : 'DOWNLOADED';
  if (failed > 0) return 'FAILED';
  if (changed > 0) return 'CHANGED';
  return 'NO_UPDATE';
};

const examSyncService = {
  /**
   * Kiểm định + chống trùng + lưu nháp cho 1 đề.
   */
  async importOneExam(feed) {
    const validation = validateExamFeed(feed);
    const result = {
      sourceExamId: validation.exam?.source_exam_id || String(feed?.source_exam_id || '').slice(0, 100) || null,
      title: validation.exam?.title || String(feed?.title || '').slice(0, 150) || null,
      outcome: 'FAILED',
      examId: null,
      stats: validation.stats,
      dropped: validation.dropped.slice(0, MAX_DROPPED_IN_LOG),
      errors: validation.errors
    };

    if (!validation.valid) return result;

    const exam = validation.exam;
    const checksum = computeExamChecksum(exam);

    try {
      const [existing] = await examSyncModel.findExistingSourceIds([exam.source_exam_id]);

      if (existing) {
        result.examId = existing.id;
        if (existing.checksum_hash === checksum) {
          result.outcome = 'NO_UPDATE';
        } else {
          await examSyncModel.markSourceChanged(existing.id, checksum);
          result.outcome = 'CHANGED';
        }
        return result;
      }

      const saved = await examSyncModel.saveSyncedExam(exam, checksum);
      result.examId = saved.examId;
      result.totalQuestions = saved.totalQuestions;
      result.totalGroups = saved.totalGroups;
      result.outcome = 'DOWNLOADED';
      return result;
    } catch (err) {
      // Lượt nhập song song đã lưu cùng source_exam_id trước -> coi như đã có
      if (err.code === 'ER_DUP_ENTRY') {
        result.outcome = 'NO_UPDATE';
        return result;
      }
      result.errors = [`Lỗi lưu CSDL: ${err.message}`];
      return result;
    }
  },

  /**
   * Nhập danh sách đề (dùng chung cho feed URL, upload JSON/HTML, CLI crawler) và ghi 1 dòng log.
   * @param {Object[]} feeds
   * @param {{ triggerType?: 'feed'|'upload'|'cli', triggeredBy?: number|null, sourceName?: string }} ctx
   */
  async importExamFeeds(feeds, { triggerType = 'upload', triggeredBy = null, sourceName } = {}) {
    const startTime = Date.now();
    const results = [];

    for (const feed of feeds) {
      results.push(await this.importOneExam(feed));
    }

    const status = summarizeStatus(results);
    const executionTimeMs = Date.now() - startTime;
    const failedResults = results.filter((r) => r.outcome === 'FAILED');
    const newExamsCount = results.filter((r) => r.outcome === 'DOWNLOADED').length;
    const droppedTotal = results.reduce((sum, r) => sum + (r.stats?.droppedQuestions || 0), 0);
    const resolvedSourceName =
      sourceName || feeds[0]?.source || hostnameOf(feeds[0]?.source_url) || 'manual-import';

    const logId = await examSyncModel.createSyncLog({
      source_name: resolvedSourceName,
      status,
      new_exams_count: newExamsCount,
      latest_remote_id: results[results.length - 1]?.sourceExamId || null,
      error_message:
        failedResults.length > 0
          ? failedResults
              .slice(0, 5)
              .map((r) => `${r.sourceExamId || '?'}: ${r.errors.join('; ')}`)
              .join(' | ')
          : null,
      execution_time_ms: executionTimeMs,
      trigger_type: triggerType,
      triggered_by: triggeredBy,
      failed_items_count: droppedTotal,
      details: { exams: results }
    });

    return {
      logId,
      status,
      newExamsCount,
      changedCount: results.filter((r) => r.outcome === 'CHANGED').length,
      failedCount: failedResults.length,
      droppedQuestions: droppedTotal,
      results,
      syncedExams: results
        .filter((r) => r.outcome === 'DOWNLOADED')
        .map((r) => ({ examId: r.examId, sourceExamId: r.sourceExamId, title: r.title, totalQuestions: r.totalQuestions })),
      executionTimeMs
    };
  },

  /**
   * POST /api/exam-sync/import – nhập đề từ JSON ExamFeed trong body.
   */
  async importFromPayload(payload, ctx = {}) {
    const feeds = extractFeedList(payload);
    if (!feeds || feeds.length === 0) {
      throw createHttpError('Body phải là 1 đề thi, mảng đề thi hoặc { exams: [...] }', 400);
    }
    if (feeds.length > MAX_EXAMS_PER_IMPORT) {
      throw createHttpError(`Tối đa ${MAX_EXAMS_PER_IMPORT} đề mỗi lần nhập`, 400);
    }
    return this.importExamFeeds(feeds, ctx);
  },

  /**
   * POST /api/exam-sync/upload – nhập đề từ HTML trang study4 ("Đáp án chi tiết" + tùy chọn "Kết quả thi").
   * @param {{ detailsHtml: string, resultHtml?: string }} pages
   */
  async importFromStudy4Html({ detailsHtml, resultHtml }, ctx = {}) {
    const { feed, warnings } = parseStudy4Html({ detailsHtml, resultHtml });
    const result = await this.importExamFeeds([feed], { ...ctx, sourceName: 'study4.com' });
    return { ...result, parserWarnings: warnings };
  },

  /**
   * POST /api/exam-sync/trigger – tải feed JSON từ EXAM_SOURCE_URL (cấu hình phía server) rồi nhập.
   * Không nhận URL từ client để tránh SSRF.
   */
  async checkAndSyncExams(ctx = {}) {
    const targetUrl = process.env.EXAM_SOURCE_URL?.trim() || BUILTIN_SOURCE;
    const sourceName = targetUrl === BUILTIN_SOURCE ? 'mock-remote' : hostnameOf(targetUrl) || 'remote-exam-source';
    const startTime = Date.now();

    let feeds;
    try {
      feeds = extractFeedList(await loadFeedData(targetUrl));
      if (!feeds) throw new Error('Định dạng dữ liệu từ nguồn đề thi không hợp lệ');
    } catch (err) {
      const executionTimeMs = Date.now() - startTime;
      await examSyncModel
        .createSyncLog({
          source_name: sourceName,
          status: 'FAILED',
          error_message: err.message,
          execution_time_ms: executionTimeMs,
          trigger_type: ctx.triggerType || 'feed',
          triggered_by: ctx.triggeredBy || null
        })
        .catch((logErr) => console.error('❌ [ExamSync] Không thể ghi log lỗi:', logErr.message));

      return {
        status: 'FAILED',
        sourceUrl: targetUrl,
        newExamsCount: 0,
        syncedExams: [],
        results: [],
        error: err.message,
        executionTimeMs
      };
    }

    const result = await this.importExamFeeds(feeds.slice(0, MAX_EXAMS_PER_IMPORT), {
      triggerType: ctx.triggerType || 'feed',
      triggeredBy: ctx.triggeredBy || null,
      sourceName
    });
    return { ...result, sourceUrl: targetUrl };
  },

  async getSyncLogs(limit = 20) {
    return examSyncModel.getSyncLogs(limit);
  },

  async listSyncedExams({ status = 'all', page = 1, limit = 20 } = {}) {
    const allowed = new Set(['all', 'draft', 'published', 'changed']);
    const normalizedStatus = allowed.has(status) ? status : 'all';
    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.max(1, Math.min(Number(limit) || 20, 100));

    const { items, totalCount } = await examSyncModel.listSyncedExams({
      status: normalizedStatus,
      limit: pageLimit,
      offset: (currentPage - 1) * pageLimit
    });

    return {
      items,
      pagination: {
        totalCount,
        currentPage,
        limit: pageLimit,
        totalPages: Math.ceil(totalCount / pageLimit) || 1
      }
    };
  },

  async getSyncedExamDetail(examId) {
    const detail = await examSyncModel.findSyncedExamDetail(examId);
    if (!detail) throw createHttpError(`Không tìm thấy đề đồng bộ #${examId}`, 404);
    return detail;
  },

  async publishSyncedExam(examId) {
    if (!(await examSyncModel.publishSyncedExam(examId))) {
      throw createHttpError(`Không tìm thấy đề đồng bộ #${examId}`, 404);
    }
  },

  async unpublishSyncedExam(examId) {
    if (!(await examSyncModel.unpublishSyncedExam(examId))) {
      throw createHttpError(`Không tìm thấy đề đồng bộ #${examId}`, 404);
    }
  },

  async dismissSourceChange(examId) {
    if (!(await examSyncModel.dismissSourceChange(examId))) {
      throw createHttpError(`Không tìm thấy đề đồng bộ #${examId}`, 404);
    }
  },

  async deleteSyncedExam(examId) {
    const outcome = await examSyncModel.deleteSyncedExam(examId);
    if (outcome === 'not_found') throw createHttpError(`Không tìm thấy đề đồng bộ #${examId}`, 404);
    if (outcome === 'published') {
      throw createHttpError('Đề đã xuất bản, hãy gỡ xuất bản trước khi xóa', 409);
    }
  }
};

module.exports = examSyncService;
