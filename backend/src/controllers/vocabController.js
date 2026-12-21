const fs = require('fs');
const vocabService = require('../services/vocabService');
const { actorOf } = require('../services/courseAccessService');

const discardUploads = (req) => {
  Object.values(req.files || {})
    .flat()
    .forEach((f) => f?.path && fs.promises.unlink(f.path).catch(() => {}));
};

const vocabController = {
  /**
   * GET /api/vocabularies - Lấy danh sách từ vựng (WBS 5.2, 5.10)
   */
  async getVocabularies(req, res, next) {
    try {
      const userId = req.user ? req.user.userId : null;
      const result = await vocabService.getVocabularies(req.query, userId, actorOf(req.user));

      res.status(200).json({
        success: true,
        message: 'Lấy danh sách từ vựng thành công',
        data: result
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/vocabularies/:id - Chi tiết 1 từ vựng
   */
  async getVocabDetails(req, res, next) {
    try {
      const { id } = req.params;
      const userId = req.user ? req.user.userId : null;
      const vocab = await vocabService.getVocabById(id, userId);

      res.status(200).json({
        success: true,
        message: 'Lấy chi tiết từ vựng thành công',
        data: vocab
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/vocabularies - Thêm 1 từ vựng mới (WBS 5.3)
   */
  async createVocab(req, res, next) {
    try {
      const vocab = await vocabService.createVocab(req.body, req.files || {}, actorOf(req.user));

      res.status(201).json({
        success: true,
        message: 'Thêm mới từ vựng thành công',
        data: vocab
      });
    } catch (err) {
      discardUploads(req);
      next(err);
    }
  },

  /**
   * POST /api/vocabularies/import-excel - Import từ vựng hàng loạt từ file Excel (WBS 5.4)
   */
  async importExcel(req, res, next) {
    try {
      if (!req.file) {
        const err = new Error('Vui lòng chọn file Excel (.xlsx, .xls, .csv) để tải lên');
        err.statusCode = 400;
        return next(err);
      }

      const result = await vocabService.importExcel(
        req.file.path,
        { courseId: req.body.courseId, topicId: req.body.topicId },
        actorOf(req.user)
      );

      const skipped = result.skippedExistingCount + result.duplicatesInFileCount;
      res.status(200).json({
        success: true,
        message:
          result.importedCount === 0
            ? `Không có từ mới: cả ${skipped} từ đã có trong ${result.scope} hoặc lặp lại trong file`
            : `Đã thêm ${result.importedCount} từ mới` + (skipped > 0 ? `, bỏ qua ${skipped} từ trùng` : ''),
        data: result
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * PUT /api/vocabularies/:id - Sửa 1 từ vựng (WBS 5.5)
   */
  async updateVocab(req, res, next) {
    try {
      const { id } = req.params;
      const vocab = await vocabService.updateVocab(id, req.body, req.files || {}, actorOf(req.user));

      res.status(200).json({
        success: true,
        message: 'Cập nhật từ vựng thành công',
        data: vocab
      });
    } catch (err) {
      discardUploads(req);
      next(err);
    }
  },

  /**
   * DELETE /api/vocabularies/:id - Xóa 1 từ vựng (WBS 5.6)
   */
  async deleteVocab(req, res, next) {
    try {
      const { id } = req.params;
      await vocabService.deleteVocab(id, actorOf(req.user));

      res.status(200).json({
        success: true,
        message: 'Xóa từ vựng thành công'
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/vocabularies/bulk-delete - Xóa nhiều từ vựng (WBS 5.7)
   */
  async bulkDeleteVocab(req, res, next) {
    try {
      const { ids } = req.body;
      const deletedCount = await vocabService.bulkDeleteVocab(ids, actorOf(req.user));

      res.status(200).json({
        success: true,
        message: `Đã xóa thành công ${deletedCount} từ vựng`,
        data: { deletedCount }
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/vocabularies/:id/mark-status - Học viên đánh dấu trạng thái từ vựng (WBS 5.9)
   */
  async markStatus(req, res, next) {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const userId = req.user.userId;

      const result = await vocabService.markUserVocabStatus(userId, id, status);

      res.status(200).json({
        success: true,
        message: 'Cập nhật trạng thái ghi nhớ từ vựng thành công',
        data: result
      });
    } catch (err) {
      next(err);
    }
  }
};

module.exports = vocabController;
