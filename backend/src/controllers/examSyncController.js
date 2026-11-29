const examSyncService = require('../services/examSyncService');

/**
 * Controller xử lý các endpoint kích hoạt và theo dõi Auto-Sync Exam.
 */
const examSyncController = {
  /**
   * POST /api/exam-sync/trigger - Kích hoạt kiểm tra & tải đề thi thủ công ngay lập tức
   */
  async triggerSync(req, res, next) {
    try {
      const sourceUrl = req.body?.sourceUrl || undefined;
      const result = await examSyncService.checkAndSyncExams(sourceUrl);

      if (result.status === 'FAILED') {
        return res.status(502).json({
          success: false,
          message: `Đồng bộ đề thi thất bại: ${result.error}`,
          data: result
        });
      }

      const message =
        result.status === 'DOWNLOADED'
          ? `Đã đồng bộ thành công ${result.newExamsCount} đề thi mới`
          : 'Không có đề thi mới từ nguồn';

      return res.status(200).json({
        success: true,
        message,
        data: result
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/exam-sync/logs - Lấy lịch sử các lần kiểm tra & đồng bộ đề thi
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
      next(err);
    }
  }
};

module.exports = examSyncController;
