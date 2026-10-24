import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Bell,
  Plus,
  Copy,
  Edit2,
  Trash2,
  Search,
  BookOpen,
  Sparkles,
  Users,
  Eye,
  Loader2,
  Calendar,
  X,
  Check,
  Filter
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import notificationService from '../../services/notificationService';
import courseService from '../../services/courseService';

const formatDateTime = (dateString) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} - ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

const ManageNotificationsPage = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);

  // Filters & Pagination
  const [keyword, setKeyword] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Bulk selection state (WBS 11.6)
  const [selectedIds, setSelectedIds] = useState([]);
  const [deletingBulk, setDeletingBulk] = useState(false);

  // Modal Thêm mới / Sửa thông báo (WBS 11.3.3, 11.4)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [targetCourseId, setTargetCourseId] = useState('');
  const [saving, setSaving] = useState(false);

  // Tải danh sách khóa học cho dropdown chọn phạm vi
  useEffect(() => {
    let isMounted = true;
    const fetchCourses = async () => {
      try {
        const res = await courseService.getCourses({ limit: 100 });
        if (isMounted) {
          setCourses(res.data || []);
        }
      } catch (err) {
        console.warn('Lỗi tải danh sách khóa học:', err);
      }
    };
    fetchCourses();
    return () => {
      isMounted = false;
    };
  }, []);

  // Tải danh sách thông báo quản trị (WBS 11.2)
  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      setLoading(true);
      try {
        const res = await notificationService.getNotifications({
          manage: 'true',
          page,
          limit: 10,
          keyword: keyword.trim() || undefined,
          courseId: selectedCourseId || undefined
        });

        if (isMounted) {
          setNotifications(res.data || []);
          if (res.pagination) {
            setTotalPages(res.pagination.totalPages || 1);
            setTotalCount(res.pagination.total || 0);
          }
          setSelectedIds([]);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải thông báo quản trị:', err);
          toast.error(err.message || 'Không thể tải danh sách thông báo');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [page, keyword, selectedCourseId, refreshTrigger]);

  // Xử lý Checkbox chọn hàng loạt
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(notifications.map((n) => n.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Mở modal tạo mới
  const handleOpenCreateModal = () => {
    setEditingItem(null);
    setTitle('');
    setContent('');
    setTargetCourseId('');
    setModalOpen(true);
  };

  // Mở modal chỉnh sửa (WBS 11.4)
  const handleOpenEditModal = (item) => {
    setEditingItem(item);
    setTitle(item.title);
    setContent(item.content);
    setTargetCourseId(item.course_id ? String(item.course_id) : '');
    setModalOpen(true);
  };

  // Lưu tạo mới hoặc chỉnh sửa thông báo
  const handleSaveNotification = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Vui lòng nhập tiêu đề thông báo');
      return;
    }
    if (!content.trim()) {
      toast.error('Vui lòng nhập nội dung thông báo');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        content: content.trim(),
        course_id: targetCourseId ? Number(targetCourseId) : null
      };

      if (editingItem) {
        await notificationService.updateNotification(editingItem.id, payload);
        toast.success('Đã cập nhật bài thông báo thành công!');
      } else {
        await notificationService.createNotification(payload);
        toast.success('Đã tạo và phát thông báo thành công!');
      }

      setModalOpen(false);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Thao tác lưu thông báo thất bại');
    } finally {
      setSaving(false);
    }
  };

  // Sao chép thông báo (Clone - WBS 11.3.4)
  const handleCloneNotification = async (id) => {
    if (!window.confirm('Bạn có muốn nhân bản bài thông báo này không?')) return;
    try {
      await notificationService.cloneNotification(id);
      toast.success('Đã nhân bản bài thông báo thành công!');
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Sao chép thông báo thất bại');
    }
  };

  // Xóa 1 thông báo (WBS 11.5)
  const handleDeleteSingle = async (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa bài thông báo này khỏi hệ thống?')) return;
    try {
      await notificationService.deleteNotification(id);
      toast.success('Đã xóa bài thông báo thành công');
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Xóa thông báo thất bại');
    }
  };

  // Xóa nhiều bài thông báo cùng lúc (WBS 11.6)
  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Bạn có chắc chắn muốn xóa ${selectedIds.length} bài thông báo đã chọn?`)) {
      return;
    }

    setDeletingBulk(true);
    try {
      const res = await notificationService.bulkDeleteNotifications(selectedIds);
      toast.success(`Đã xóa thành công ${res.deletedCount || selectedIds.length} bài thông báo!`);
      setSelectedIds([]);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Xóa hàng loạt thất bại');
    } finally {
      setDeletingBulk(false);
    }
  };

  const isAllSelected = notifications.length > 0 && selectedIds.length === notifications.length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header trang quản trị */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/30">
                <Bell className="w-6 h-6" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Quản trị Thông báo Hệ thống
              </h1>
            </div>
            <p className="text-slate-400 text-sm mt-1">
              Phát thông báo tới toàn thể học viên hoặc gửi thông tin riêng theo từng khóa học.
            </p>
          </div>

          <div className="flex items-center space-x-3 self-start sm:self-auto">
            {selectedIds.length > 0 && (
              <button
                onClick={handleBulkDelete}
                disabled={deletingBulk}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-rose-600/20 text-rose-300 hover:bg-rose-600 hover:text-white border border-rose-500/40 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                {deletingBulk ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>Xóa {selectedIds.length} thông báo</span>
              </button>
            )}

            <button
              onClick={handleOpenCreateModal}
              className="inline-flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-md transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo thông báo mới</span>
            </button>
          </div>
        </div>

        {/* Thanh tìm kiếm & Bộ lọc */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo tiêu đề hoặc nội dung thông báo..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                setPage(1);
              }}
              className="bg-slate-950 border border-slate-700 text-xs text-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">Tất cả phạm vi (Toàn hệ thống & Khóa học)</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  Khóa: {c.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Bảng danh sách thông báo */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-2" />
              <p className="text-sm">Đang tải danh sách thông báo quản trị...</p>
            </div>
          ) : notifications.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <Bell className="w-12 h-12 mx-auto mb-2 opacity-40 text-slate-500" />
              <p className="text-base font-semibold text-slate-300">Chưa có bài thông báo nào</p>
              <p className="text-xs text-slate-500 mt-1">Bấm "Tạo thông báo mới" để gửi tin tức đến học viên.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
                    <th className="p-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={isAllSelected}
                        onChange={handleSelectAll}
                        className="rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-0 cursor-pointer"
                      />
                    </th>
                    <th className="py-4 px-3">Tiêu đề & Nội dung</th>
                    <th className="py-4 px-3">Phạm vi gửi</th>
                    <th className="py-4 px-3">Người tạo</th>
                    <th className="py-4 px-3 text-center">Người nhận / Đã xem</th>
                    <th className="py-4 px-3">Ngày tạo</th>
                    <th className="py-4 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {notifications.map((item) => {
                    const isSelected = selectedIds.includes(item.id);

                    return (
                      <tr
                        key={item.id}
                        className={`transition hover:bg-slate-800/40 ${
                          isSelected ? 'bg-blue-900/10' : ''
                        }`}
                      >
                        <td className="p-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(item.id)}
                            className="rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-0 cursor-pointer"
                          />
                        </td>

                        <td className="py-4 px-3 max-w-sm">
                          <div className="font-bold text-white text-sm line-clamp-1">
                            {item.title}
                          </div>
                          <div className="text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">
                            {item.content}
                          </div>
                        </td>

                        <td className="py-4 px-3 whitespace-nowrap">
                          {item.course_title ? (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                              <BookOpen className="w-3 h-3" />
                              <span className="truncate max-w-[150px]">{item.course_title}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                              <Sparkles className="w-3 h-3" />
                              <span>Toàn hệ thống</span>
                            </span>
                          )}
                        </td>

                        <td className="py-4 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-200">
                            {item.sender_name || 'Hệ thống'}
                          </div>
                          <div className="text-[10px] text-slate-500">{item.sender_role}</div>
                        </td>

                        <td className="py-4 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-slate-950 rounded-xl border border-slate-800">
                            <Users className="w-3.5 h-3.5 text-blue-400" />
                            <span className="font-bold text-white">{item.recipient_count || 0}</span>
                            <span className="text-slate-500">|</span>
                            <Eye className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400 font-semibold">{item.read_count || 0}</span>
                          </div>
                        </td>

                        <td className="py-4 px-3 whitespace-nowrap text-slate-400">
                          <div className="flex items-center space-x-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-500" />
                            <span>{formatDateTime(item.created_at)}</span>
                          </div>
                        </td>

                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center space-x-1">
                            {/* Nút Sao chép (Clone - WBS 11.3.4) */}
                            <button
                              onClick={() => handleCloneNotification(item.id)}
                              className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                              title="Sao chép từ thông báo này"
                            >
                              <Copy className="w-4 h-4" />
                            </button>

                            {/* Nút Sửa (WBS 11.4) */}
                            <button
                              onClick={() => handleOpenEditModal(item)}
                              className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                              title="Chỉnh sửa thông báo"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>

                            {/* Nút Xóa (WBS 11.5) */}
                            <button
                              onClick={() => handleDeleteSingle(item.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                              title="Xóa thông báo"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Phân trang */}
          {totalPages > 1 && (
            <div className="p-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <div>
                Trang <strong>{page}</strong> / <strong>{totalPages}</strong> ({totalCount} bài thông báo)
              </div>
              <div className="flex items-center space-x-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  Trước
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>

        {/* MODAL TẠO MỚI / CHỈNH SỬA THÔNG BÁO (WBS 11.3.3, 11.4) */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl p-6 sm:p-8 space-y-6 shadow-2xl animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 bg-blue-600/20 text-blue-400 rounded-xl">
                    <Bell className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-white">
                    {editingItem ? 'Chỉnh sửa bài thông báo' : 'Tạo và phát thông báo mới'}
                  </h3>
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-white rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveNotification} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Phạm vi thông báo <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={targetCourseId}
                    onChange={(e) => setTargetCourseId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Toàn hệ thống (Gửi cho tất cả học viên)</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        Khóa học: {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Tiêu đề thông báo <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={150}
                    placeholder="Ví dụ: Khai giảng khóa luyện đề TOEIC 750+..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <div className="text-right text-[10px] text-slate-500">
                    {title.length}/150 ký tự
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Nội dung thông báo <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows="5"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Nhập chi tiết nội dung thông báo gửi đến học viên..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 leading-relaxed"
                  />
                </div>

                <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-md transition cursor-pointer"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    <span>{editingItem ? 'Lưu cập nhật' : 'Phát thông báo'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default ManageNotificationsPage;
