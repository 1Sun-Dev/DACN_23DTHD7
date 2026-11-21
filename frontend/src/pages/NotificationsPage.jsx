import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Bell,
  CheckCheck,
  Search,
  BookOpen,
  Sparkles,
  Clock,
  Flame,
  Mail,
  Loader2,
  Calendar,
  Send,
  Save,
  CheckCircle2
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import notificationService from '../services/notificationService';

const formatDateTime = (dateString) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} - ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

const NotificationsPage = () => {
  // Notifications State
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Study Reminder State (WBS 11.7)
  const [reminderTime, setReminderTime] = useState('20:00');
  const [isEnabled, setIsEnabled] = useState(true);
  const [savingReminder, setSavingReminder] = useState(false);
  const [testingReminder, setTestingReminder] = useState(false);

  // 1. Tải danh sách thông báo
  useEffect(() => {
    let isMounted = true;

    const loadNotifications = async () => {
      setLoading(true);
      try {
        const res = await notificationService.getNotifications({
          page,
          limit: 10,
          keyword: keyword.trim() || undefined,
          unreadOnly: unreadOnly ? true : undefined
        });

        if (isMounted) {
          setNotifications(res.data || []);
          setUnreadCount(res.unreadCount || 0);
          if (res.pagination) {
            setTotalPages(res.pagination.totalPages || 1);
            setTotalCount(res.pagination.total || 0);
          }
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải thông báo:', err);
          toast.error(err.message || 'Không thể tải thông báo');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadNotifications();

    return () => {
      isMounted = false;
    };
  }, [page, keyword, unreadOnly]);

  // 2. Tải cấu hình nhắc nhở học tập hàng ngày
  useEffect(() => {
    let isMounted = true;

    const loadReminder = async () => {
      try {
        const data = await notificationService.getStudyReminder();
        if (isMounted && data) {
          if (data.reminder_time) {
            setReminderTime(data.reminder_time.substring(0, 5));
          }
          setIsEnabled(Boolean(data.is_enabled));
        }
      } catch (err) {
        if (isMounted) {
          console.warn('Lỗi tải cấu hình nhắc học:', err);
        }
      }
    };

    loadReminder();

    return () => {
      isMounted = false;
    };
  }, []);

  // Đánh dấu 1 thông báo đã đọc
  const handleMarkAsRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((item) => (item.id === id ? { ...item, is_read: 1 } : item))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      toast.success('Đã đánh dấu đã đọc');
    } catch (err) {
      toast.error(err.message || 'Thao tác thất bại');
    }
  };

  // Đánh dấu tất cả thông báo đã đọc
  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: 1 })));
      setUnreadCount(0);
      toast.success('Đã đánh dấu tất cả thông báo là đã đọc');
    } catch (err) {
      toast.error(err.message || 'Thao tác thất bại');
    }
  };

  // Lưu cấu hình Đặt lịch nhắc học (WBS 11.7.3)
  const handleSaveReminder = async () => {
    setSavingReminder(true);
    try {
      await notificationService.upsertStudyReminder({
        reminder_time: reminderTime,
        is_enabled: isEnabled
      });
      toast.success(`Đã lưu lịch nhắc học hàng ngày lúc ${reminderTime}!`);
    } catch (err) {
      toast.error(err.message || 'Lưu cài đặt nhắc học thất bại');
    } finally {
      setSavingReminder(false);
    }
  };

  // Gửi thử nghiệm email nhắc học (WBS 11.7.3)
  const handleTestSendReminder = async () => {
    setTestingReminder(true);
    try {
      const res = await notificationService.sendTestReminder();
      toast.success(`Đã gửi email nhắc học thử nghiệm tới ${res.email}! Hãy kiểm tra hòm thư.`);
    } catch (err) {
      toast.error(err.message || 'Không thể gửi email thử nghiệm');
    } finally {
      setTestingReminder(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-blue-600/20 text-blue-400 rounded-2xl border border-blue-500/30">
                <Bell className="w-6 h-6" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Thông báo & Nhắc nhở học tập
              </h1>
            </div>
            <p className="text-slate-400 text-sm mt-1">
              Theo dõi tin tức lớp học, thông báo bài giảng và duy trì chuỗi học tập hàng ngày.
            </p>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="inline-flex items-center space-x-2 px-4 py-2 bg-slate-900 border border-slate-700 hover:border-slate-600 text-sm font-semibold text-slate-200 hover:text-white rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
            >
              <CheckCheck className="w-4 h-4 text-emerald-400" />
              <span>Đánh dấu tất cả đã đọc ({unreadCount})</span>
            </button>
          )}
        </div>

        {/* 1. KHU VỰC CÀI ĐẶT ĐẶT LỊCH NHẮC HỌC HÀNG NGÀY (WBS 11.7) */}
        <div className="bg-gradient-to-r from-blue-900/30 via-slate-900 to-purple-900/30 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center space-x-2 px-3 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full text-xs font-bold uppercase tracking-wider">
                <Flame className="w-3.5 h-3.5" />
                <span>Giữ chuỗi ngày học Streak</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white">
                Đặt lịch nhắc nhở học tiếng Anh hàng ngày
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Hệ thống sẽ gửi email nhắc nhở vào đúng khung giờ bạn chọn để giúp bạn ôn luyện từ vựng, giải đề thi thử và không bị gián đoạn chuỗi ngày học.
              </p>
            </div>

            {/* Bảng điều khiển lịch hẹn */}
            <div className="bg-slate-950/80 border border-slate-700/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-4 shrink-0">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center space-x-1">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  <span>Giờ hẹn học</span>
                </label>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-white font-mono font-bold text-base px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center space-x-1">
                  <Mail className="w-3.5 h-3.5 text-purple-400" />
                  <span>Nhận qua Email</span>
                </label>
                <label className="relative inline-flex items-center cursor-pointer mt-1">
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => setIsEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                  <span className="ml-2 text-xs font-medium text-slate-300">
                    {isEnabled ? 'Đang bật' : 'Tắt'}
                  </span>
                </label>
              </div>

              <div className="flex sm:flex-col gap-2 pt-2 sm:pt-0">
                <button
                  onClick={handleSaveReminder}
                  disabled={savingReminder}
                  className="flex-1 inline-flex items-center justify-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {savingReminder ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Lưu lịch hẹn</span>
                </button>

                <button
                  onClick={handleTestSendReminder}
                  disabled={testingReminder}
                  className="flex-1 inline-flex items-center justify-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-medium transition cursor-pointer disabled:opacity-50 border border-slate-700/60"
                  title="Gửi thử một email mẫu đến địa chỉ email tài khoản của bạn"
                >
                  {testingReminder ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>Gửi thử email</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 2. BỘ LỌC VÀ DANH SÁCH THÔNG BÁO (WBS 11.2) */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Tabs: Tất cả / Chưa đọc */}
            <div className="flex items-center space-x-1 bg-slate-900 p-1 rounded-xl border border-slate-800 self-start">
              <button
                onClick={() => {
                  setUnreadOnly(false);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  !unreadOnly
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Tất cả thông báo
              </button>
              <button
                onClick={() => {
                  setUnreadOnly(true);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center space-x-1 ${
                  unreadOnly
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>Chưa đọc</span>
                {unreadCount > 0 && (
                  <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] flex items-center justify-center font-bold">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>

            {/* Ô tìm kiếm */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm kiếm thông báo..."
                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Danh sách thông báo */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-2" />
              <p className="text-sm">Đang tải danh sách thông báo...</p>
            </div>
          ) : notifications.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-slate-800 rounded-3xl bg-slate-950/40">
              <Bell className="w-12 h-12 text-slate-600 mx-auto mb-2 opacity-50" />
              <p className="text-base font-semibold text-slate-300">Không có thông báo nào</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                {unreadOnly
                  ? 'Bạn đã đọc tất cả thông báo rồi! Hãy tiếp tục duy trì việc học tập đều đặn nhé.'
                  : 'Chưa có thông báo nào được phát ra trong hệ thống.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((item) => {
                const isUnread = !item.is_read;

                return (
                  <div
                    key={item.id}
                    className={`border rounded-2xl p-5 transition flex flex-col sm:flex-row items-start justify-between gap-4 ${
                      isUnread
                        ? 'bg-slate-900 border-blue-500/40 shadow-sm shadow-blue-500/5'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start space-x-3.5 min-w-0">
                      <div
                        className={`p-2.5 rounded-2xl shrink-0 mt-0.5 ${
                          item.course_id
                            ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
                            : 'bg-purple-600/20 text-purple-400 border border-purple-500/30'
                        }`}
                      >
                        {item.course_id ? (
                          <BookOpen className="w-5 h-5" />
                        ) : (
                          <Sparkles className="w-5 h-5" />
                        )}
                      </div>

                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3
                            className={`text-sm sm:text-base font-bold ${
                              isUnread ? 'text-white' : 'text-slate-300'
                            }`}
                          >
                            {item.title}
                          </h3>

                          {isUnread && (
                            <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[10px] font-bold rounded-full">
                              Mới
                            </span>
                          )}

                          {item.course_title ? (
                            <span className="px-2 py-0.5 bg-slate-800 text-blue-300 border border-slate-700 text-[10px] font-medium rounded-full truncate max-w-[200px]">
                              Khóa: {item.course_title}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 bg-slate-800 text-purple-300 border border-slate-700 text-[10px] font-medium rounded-full">
                              Toàn hệ thống
                            </span>
                          )}
                        </div>

                        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {item.content}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
                          <span className="flex items-center space-x-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>{formatDateTime(item.created_at)}</span>
                          </span>

                          {item.sender_name && (
                            <span>
                              Người gửi: <strong className="text-slate-400">{item.sender_name}</strong> ({item.sender_role})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Nút đánh dấu đã đọc */}
                    {isUnread && (
                      <button
                        onClick={() => handleMarkAsRead(item.id)}
                        className="inline-flex items-center space-x-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition border border-slate-700/60 shrink-0 cursor-pointer self-end sm:self-center"
                        title="Đánh dấu đã đọc thông báo này"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" />
                        <span>Đã đọc</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Phân trang */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-800 text-xs text-slate-400">
              <div>
                Hiển thị trang <strong>{page}</strong> trên tổng số <strong>{totalPages}</strong> trang ({totalCount} thông báo)
              </div>
              <div className="flex items-center space-x-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  Trước
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default NotificationsPage;
