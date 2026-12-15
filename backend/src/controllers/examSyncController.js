const examSyncService = require('../services/examSyncService');

const STATUS_MESSAGES = {
  DOWNLOADED: (r) => `Đã nhập ${r.newExamsCount} đề mới ở trạng thái nháp, chờ xuất bản`,
  PARTIAL: (r) =>
    `Đã nhập ${r.newExamsCount} đề nháp; ${r.droppedQuestions} câu bị loại, ${r.failedCount} đề lỗi`,
  CHANGED: (r) => `Không có đề mới; ${r.changedCount} đề có nội dung nguồn thay đổi cần xử lý`,
  NO_UPDATE: () => 'Không có đề thi mới',
  FAILED: (r) => `Đồng bộ đề thi thất bại${r.error ? `: ${r.error}` : ''}`
};

const sendSyncResult = (res, result) => {
  const message = (STATUS_MESSAGES[result.status] || STATUS_MESSAGES.NO_UPDATE)(result);
  return res.status(result.status === 'FAILED' ? 422 : 200).json({
    success: result.status !== 'FAILED',
    message,
    data: result
  });
};

const ctxFrom = (req, defaultTrigger) => ({
  triggeredBy: req.user?.userId || null,
  triggerType: req.get('x-sync-client') === 'cli' ? 'cli' : defaultTrigger
});

/**
 * Controller Thu thập & Đồng bộ đề thi (docs/plans/exam-crawler-study4.md mục 7).
 */
const examSyncController = {
  /**
   * POST /api/exam-sync/trigger – tải feed JSON từ EXAM_SOURCE_URL (cấu hình server) và nhập
   */
  async triggerSync(req, res, next) {
    try {
      const result = await examSyncService.checkAndSyncExams({ triggeredBy: req.user?.userId || null });
      if (result.status === 'FAILED' && result.results.length === 0) {
        return res.status(502).json({ success: false, message: STATUS_MESSAGES.FAILED(result), data: result });
      }
      return sendSyncResult(res, result);
    } catch (err) {
      return next(err);
    }
  },

  /**
   * POST /api/exam-sync/import – nhập ExamFeed JSON trong body
   */
  async importFeed(req, res, next) {
    try {
      const result = await examSyncService.importFromPayload(req.body, ctxFrom(req, 'upload'));
      return sendSyncResult(res, result);
    } catch (err) {
      return next(err);
    }
  },

  /**
   * POST /api/exam-sync/upload – multipart: details (bắt buộc), result (tùy chọn) là file .html study4
   */
  async uploadStudy4(req, res, next) {
    try {
      const detailsFile = req.files?.details?.[0];
      const resultFile = req.files?.result?.[0];
      if (!detailsFile) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu file "details" (trang "Đáp án chi tiết" của study4, lưu dạng .html)'
        });
      }

      const result = await examSyncService.importFromStudy4Html(
        {
          detailsHtml: detailsFile.buffer.toString('utf8'),
          resultHtml: resultFile ? resultFile.buffer.toString('utf8') : undefined
        },
        ctxFrom(req, 'upload')
      );
      return sendSyncResult(res, result);
    } catch (err) {
      return next(err);
    }
  },

  /**
   * GET /api/exam-sync/logs
   */
  async getLogs(req, res, next) {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 20;
      const logs = await examSyncService.getSyncLogs(limit);
      return res.status(200).json({
        success: true,
        message: 'Lấy lịch sử đồng bộ đề thi thành công',
        data: logs
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * GET /api/exam-sync/exams?status=draft|published|changed|all&page=&limit=
   */
  async listSyncedExams(req, res, next) {
    try {
      const { status, page, limit } = req.query;
      const result = await examSyncService.listSyncedExams({ status, page, limit });
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách đề đồng bộ thành công',
        data: result.items,
        pagination: result.pagination
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * GET /api/exam-sync/exams/:id – xem trước đề (kèm đáp án, nhóm câu)
   */
  async getSyncedExam(req, res, next) {
    try {
      const data = await examSyncService.getSyncedExamDetail(req.params.id);
      return res.status(200).json({ success: true, message: 'Lấy chi tiết đề đồng bộ thành công', data });
    } catch (err) {
      return next(err);
    }
  },

  async publishSyncedExam(req, res, next) {
    try {
      await examSyncService.publishSyncedExam(req.params.id);
      return res.status(200).json({ success: true, message: `Đã xuất bản đề #${req.params.id}` });
    } catch (err) {
      return next(err);
    }
  },

  async unpublishSyncedExam(req, res, next) {
    try {
      await examSyncService.unpublishSyncedExam(req.params.id);
      return res.status(200).json({ success: true, message: `Đã gỡ xuất bản đề #${req.params.id}` });
    } catch (err) {
      return next(err);
    }
  },

  async dismissSourceChange(req, res, next) {
    try {
      await examSyncService.dismissSourceChange(req.params.id);
      return res.status(200).json({
        success: true,
        message: `Đã bỏ đánh dấu thay đổi nguồn cho đề #${req.params.id}`
      });
    } catch (err) {
      return next(err);
    }
  },

  async deleteSyncedExam(req, res, next) {
    try {
      await examSyncService.deleteSyncedExam(req.params.id);
      return res.status(200).json({ success: true, message: `Đã xóa đề nháp #${req.params.id}` });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = examSyncController;
