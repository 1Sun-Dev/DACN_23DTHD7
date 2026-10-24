const { pool } = require('../config/db');
const notificationModel = require('../models/notificationModel');
const { sendStudyReminderEmail } = require('../utils/mailer');

const notificationService = {
  /**
   * Lấy danh sách thông báo cho học viên / người dùng (WBS 11.2)
   */
  async getUserNotifications(userId, query = {}) {
    const { page = 1, limit = 20, unreadOnly = false, keyword } = query;
    const isUnreadOnly = unreadOnly === 'true' || unreadOnly === true;

    const [data, unreadCount] = await Promise.all([
      notificationModel.getUserNotifications(userId, {
        page,
        limit,
        unreadOnly: isUnreadOnly,
        keyword
      }),
      notificationModel.countUserUnread(userId)
    ]);

    return {
      ...data,
      unreadCount
    };
  },

  /**
   * Đánh dấu 1 thông báo là đã đọc (WBS 11.2)
   */
  async markAsRead(userId, notificationId) {
    const affected = await notificationModel.markAsRead(userId, notificationId);
    const unreadCount = await notificationModel.countUserUnread(userId);
    return {
      notificationId: Number(notificationId),
      is_read: true,
      unreadCount
    };
  },

  /**
   * Đánh dấu tất cả thông báo là đã đọc
   */
  async markAllAsRead(userId) {
    await notificationModel.markAllAsRead(userId);
    return {
      success: true,
      unreadCount: 0
    };
  },

  /**
   * Lấy danh sách toàn bộ thông báo hệ thống (Dành cho Giảng viên / Quản trị viên)
   */
  async getAdminNotifications(query = {}) {
    const { page = 1, limit = 15, keyword, courseId, senderId } = query;
    return notificationModel.getAllNotifications({
      page,
      limit,
      keyword,
      courseId: courseId ? Number(courseId) : undefined,
      senderId: senderId ? Number(senderId) : undefined
    });
  },

  /**
   * Tạo 1 thông báo mới gửi toàn hệ thống hoặc theo khóa học trong một Transaction (WBS 11.3.3)
   */
  async createNotification({ senderId, courseId, title, content }) {
    if (!title || !title.trim()) {
      const err = new Error('Tiêu đề thông báo không được để trống');
      err.statusCode = 400;
      throw err;
    }
    if (!content || !content.trim()) {
      const err = new Error('Nội dung thông báo không được để trống');
      err.statusCode = 400;
      throw err;
    }
    if (title.trim().length > 150) {
      const err = new Error('Tiêu đề thông báo không được vượt quá 150 ký tự');
      err.statusCode = 400;
      throw err;
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Kiểm tra khóa học nếu có truyền courseId
      const finalCourseId = courseId ? Number(courseId) : null;
      if (finalCourseId) {
        const [courses] = await connection.query('SELECT id, title FROM courses WHERE id = ?', [finalCourseId]);
        if (courses.length === 0) {
          const err = new Error('Khóa học được chỉ định không tồn tại');
          err.statusCode = 404;
          throw err;
        }
      }

      // Xác định danh sách người nhận
      const recipientUserIds = await notificationModel.getRecipientUserIds(finalCourseId, connection);

      // Thêm thông báo và phân phối tới người nhận
      const notificationId = await notificationModel.createNotificationWithRecipients(connection, {
        sender_id: senderId,
        course_id: finalCourseId,
        title: title.trim(),
        content: content.trim(),
        recipientUserIds
      });

      await connection.commit();

      const created = await notificationModel.findById(notificationId);
      return {
        ...created,
        recipient_count: recipientUserIds.length
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * Sao chép nội dung từ thông báo cũ để tạo nhanh thông báo mới trong Transaction (WBS 11.3.4)
   */
  async cloneNotification(id, senderId) {
    const original = await notificationModel.findById(id);
    if (!original) {
      const err = new Error('Không tìm thấy bài thông báo gốc để sao chép');
      err.statusCode = 404;
      throw err;
    }

    const clonedTitle = `[Bản sao] ${original.title}`.substring(0, 150);

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const recipientUserIds = await notificationModel.getRecipientUserIds(original.course_id, connection);

      const newNotificationId = await notificationModel.createNotificationWithRecipients(connection, {
        sender_id: senderId,
        course_id: original.course_id,
        title: clonedTitle,
        content: original.content,
        recipientUserIds
      });

      await connection.commit();

      const cloned = await notificationModel.findById(newNotificationId);
      return {
        ...cloned,
        recipient_count: recipientUserIds.length
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * Chỉnh sửa 1 thông báo (WBS 11.4)
   */
  async updateNotification(id, senderId, userRole, { title, content, courseId }) {
    if (!title || !title.trim()) {
      const err = new Error('Tiêu đề thông báo không được để trống');
      err.statusCode = 400;
      throw err;
    }
    if (!content || !content.trim()) {
      const err = new Error('Nội dung thông báo không được để trống');
      err.statusCode = 400;
      throw err;
    }

    const notif = await notificationModel.findById(id);
    if (!notif) {
      const err = new Error('Không tìm thấy bài thông báo');
      err.statusCode = 404;
      throw err;
    }

    // Phân quyền: Người tạo thông báo hoặc Quản trị viên mới được sửa
    const isOwner = notif.sender_id === Number(senderId);
    const isAdmin = userRole === 'Admin';
    if (!isOwner && !isAdmin) {
      const err = new Error('Bạn không có quyền chỉnh sửa bài thông báo này');
      err.statusCode = 403;
      throw err;
    }

    const finalCourseId = courseId ? Number(courseId) : null;
    await notificationModel.updateNotification(id, {
      title: title.trim(),
      content: content.trim(),
      course_id: finalCourseId
    });

    return notificationModel.findById(id);
  },

  /**
   * Xóa 1 thông báo (WBS 11.5)
   */
  async deleteNotification(id, senderId, userRole) {
    const notif = await notificationModel.findById(id);
    if (!notif) {
      const err = new Error('Không tìm thấy bài thông báo');
      err.statusCode = 404;
      throw err;
    }

    const isOwner = notif.sender_id === Number(senderId);
    const isAdmin = userRole === 'Admin';
    if (!isOwner && !isAdmin) {
      const err = new Error('Bạn không có quyền xóa bài thông báo này');
      err.statusCode = 403;
      throw err;
    }

    await notificationModel.deleteNotification(id);
    return {
      id: Number(id),
      message: 'Xóa bài thông báo thành công'
    };
  },

  /**
   * Xóa nhiều bài thông báo (WBS 11.6)
   */
  async bulkDeleteNotifications(ids, senderId, userRole) {
    if (!Array.isArray(ids) || ids.length === 0) {
      const err = new Error('Danh sách ID thông báo cần xóa không hợp lệ');
      err.statusCode = 400;
      throw err;
    }

    // Nếu không phải Admin, lọc ra chỉ những thông báo do người này tạo
    let targetIds = ids.map(Number);
    if (userRole !== 'Admin') {
      const [rows] = await pool.query(
        'SELECT id FROM notifications WHERE id IN (?) AND sender_id = ?',
        [targetIds, senderId]
      );
      targetIds = rows.map((r) => r.id);
      if (targetIds.length === 0) {
        const err = new Error('Bạn không có quyền xóa các thông báo này');
        err.statusCode = 403;
        throw err;
      }
    }

    const affected = await notificationModel.bulkDeleteNotifications(targetIds);
    return {
      deletedCount: affected,
      ids: targetIds
    };
  },

  /**
   * Lấy cấu hình Đặt lịch nhắc học của học viên (WBS 11.7)
   */
  async getStudyReminder(userId) {
    const reminder = await notificationModel.getStudyReminder(userId);
    if (!reminder) {
      return {
        user_id: userId,
        reminder_time: '20:00:00',
        is_enabled: 1
      };
    }
    return reminder;
  },

  /**
   * Đặt lịch nhắc nhở học tập hàng ngày (WBS 11.7.3)
   */
  async upsertStudyReminder(userId, { reminder_time, is_enabled }) {
    if (!reminder_time) {
      const err = new Error('Vui lòng chọn thời gian nhắc nhở học tập');
      err.statusCode = 400;
      throw err;
    }

    // Chuẩn hóa định dạng thời gian HH:mm thành HH:mm:00
    let formattedTime = reminder_time.trim();
    if (/^\d{2}:\d{2}$/.test(formattedTime)) {
      formattedTime = `${formattedTime}:00`;
    }
    if (!/^\d{2}:\d{2}:\d{2}$/.test(formattedTime)) {
      const err = new Error('Định dạng thời gian nhắc nhở không hợp lệ (HH:mm hoặc HH:mm:ss)');
      err.statusCode = 400;
      throw err;
    }

    const enabled = is_enabled === true || is_enabled === 1 || is_enabled === '1';

    await notificationModel.upsertStudyReminder(userId, {
      reminder_time: formattedTime,
      is_enabled: enabled
    });

    return notificationModel.getStudyReminder(userId);
  },

  /**
   * Thử nghiệm gửi email nhắc nhở học tập theo lịch hẹn (WBS 11.7.3)
   */
  async sendTestReminder(userId) {
    const user = await notificationModel.getUserWithProfile(userId);
    if (!user) {
      const err = new Error('Không tìm thấy thông tin người dùng');
      err.statusCode = 404;
      throw err;
    }

    const reminder = await notificationModel.getStudyReminder(userId);
    const reminderTime = reminder ? reminder.reminder_time.substring(0, 5) : '20:00';

    const result = await sendStudyReminderEmail({
      to: user.email,
      username: user.username,
      streakDays: user.streak_days,
      reminderTime
    });

    return {
      success: result.success,
      email: user.email,
      reminderTime,
      streakDays: user.streak_days,
      mock: !!result.mock
    };
  }
};

module.exports = notificationService;
