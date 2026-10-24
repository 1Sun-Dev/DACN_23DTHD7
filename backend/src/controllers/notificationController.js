const notificationService = require('../services/notificationService');

/**
 * Controller xử lý các yêu cầu Quản lý thông báo và Nhắc nhở học tập (WBS 11.0)
 */
const notificationController = {
  /**
   * GET /api/notifications
   * Lấy danh sách thông báo của người dùng kèm unreadCount (hoặc danh sách quản lý cho Giảng viên/Admin) (WBS 11.2)
   */
  async getNotifications(req, res, next) {
    try {
      const userId = req.user.userId;
      const userRole = req.user.role;
      const isManageMode = req.query.manage === 'true';

      // Nếu Giảng viên / Quản trị viên truy vấn trang quản lý
      if (isManageMode && ['Admin', 'Teacher'].includes(userRole)) {
        const result = await notificationService.getAdminNotifications(req.query);
        return res.status(200).json({
          success: true,
          message: 'Lấy danh sách thông báo quản trị thành công',
          data: result.items,
          pagination: {
            total: result.total,
            page: result.page,
            limit: result.limit,
            totalPages: result.totalPages
          }
        });
      }

      const result = await notificationService.getUserNotifications(userId, req.query);
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách thông báo thành công',
        data: result.items,
        unreadCount: result.unreadCount,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages
        }
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * PUT /api/notifications/:id/read
   * Đánh dấu 1 thông báo là đã đọc (WBS 11.2)
   */
  async markAsRead(req, res, next) {
    try {
      const userId = req.user.userId;
      const { id } = req.params;

      const result = await notificationService.markAsRead(userId, id);
      return res.status(200).json({
        success: true,
        message: 'Đã đánh dấu thông báo là đã đọc',
        data: result
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * PUT /api/notifications/read-all
   * Đánh dấu tất cả thông báo là đã đọc
   */
  async markAllAsRead(req, res, next) {
    try {
      const userId = req.user.userId;
      const result = await notificationService.markAllAsRead(userId);
      return res.status(200).json({
        success: true,
        message: 'Đã đánh dấu tất cả thông báo là đã đọc',
        data: result
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/notifications
   * Tạo 1 bài thông báo mới gửi toàn hệ thống hoặc theo khóa học (Role 'Admin', 'Teacher') (WBS 11.3.3)
   */
  async createNotification(req, res, next) {
    try {
      const senderId = req.user.userId;
      const { title, content, course_id } = req.body;

      const newNotif = await notificationService.createNotification({
        senderId,
        courseId: course_id,
        title,
        content
      });

      return res.status(201).json({
        success: true,
        message: 'Tạo và phát thông báo thành công',
        data: newNotif
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/notifications/:id/clone
   * Sao chép nội dung từ bài thông báo đã tạo (WBS 11.3.4)
   */
  async cloneNotification(req, res, next) {
    try {
      const { id } = req.params;
      const senderId = req.user.userId;

      const cloned = await notificationService.cloneNotification(id, senderId);
      return res.status(201).json({
        success: true,
        message: 'Sao chép bài thông báo thành công',
        data: cloned
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * PUT /api/notifications/:id
   * Sửa 1 bài thông báo (WBS 11.4)
   */
  async updateNotification(req, res, next) {
    try {
      const { id } = req.params;
      const senderId = req.user.userId;
      const userRole = req.user.role;
      const { title, content, course_id } = req.body;

      const updated = await notificationService.updateNotification(id, senderId, userRole, {
        title,
        content,
        courseId: course_id
      });

      return res.status(200).json({
        success: true,
        message: 'Cập nhật bài thông báo thành công',
        data: updated
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * DELETE /api/notifications/:id
   * Xóa 1 bài thông báo (WBS 11.5)
   */
  async deleteNotification(req, res, next) {
    try {
      const { id } = req.params;
      const senderId = req.user.userId;
      const userRole = req.user.role;

      const result = await notificationService.deleteNotification(id, senderId, userRole);
      return res.status(200).json({
        success: true,
        message: 'Xóa bài thông báo thành công',
        data: result
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/notifications/bulk-delete
   * Xóa nhiều bài thông báo cùng lúc (WBS 11.6)
   */
  async bulkDeleteNotifications(req, res, next) {
    try {
      const senderId = req.user.userId;
      const userRole = req.user.role;
      const { ids } = req.body;

      const result = await notificationService.bulkDeleteNotifications(ids, senderId, userRole);
      return res.status(200).json({
        success: true,
        message: `Đã xóa thành công ${result.deletedCount} bài thông báo`,
        data: result
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * GET /api/notifications/reminder
   * Lấy cấu hình Đặt lịch nhắc học hàng ngày (WBS 11.7.3)
   */
  async getStudyReminder(req, res, next) {
    try {
      const userId = req.user.userId;
      const reminder = await notificationService.getStudyReminder(userId);
      return res.status(200).json({
        success: true,
        message: 'Lấy cấu hình nhắc nhở học tập thành công',
        data: reminder
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/notifications/reminder
   * Cài đặt / cập nhật lịch nhắc học hàng ngày (WBS 11.7.3)
   */
  async upsertStudyReminder(req, res, next) {
    try {
      const userId = req.user.userId;
      const { reminder_time, is_enabled } = req.body;

      const updated = await notificationService.upsertStudyReminder(userId, {
        reminder_time,
        is_enabled
      });

      return res.status(200).json({
        success: true,
        message: 'Cập nhật lịch nhắc nhở học tập thành công',
        data: updated
      });
    } catch (error) {
      next(error);
    }
  },

  /**
   * POST /api/notifications/reminder/test-send
   * Gửi email nhắc nhở học tập thử nghiệm (WBS 11.7.3)
   */
  async sendTestReminder(req, res, next) {
    try {
      const userId = req.user.userId;
      const result = await notificationService.sendTestReminder(userId);
      return res.status(200).json({
        success: true,
        message: `Đã gửi email nhắc nhở học tập thành công tới ${result.email}`,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = notificationController;
