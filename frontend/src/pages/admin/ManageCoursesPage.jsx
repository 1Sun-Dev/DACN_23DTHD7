import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Plus,
  Trash2,
  Edit2,
  Search,
  BookOpen,
  X,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Video,
  Lock,
  UserPlus
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import courseService from '../../services/courseService';
import useAuth from '../../hooks/useAuth';
import AssignTeachersModal from '../../components/admin/AssignTeachersModal';

const teacherName = (t) => t.full_name || t.username || t.email;

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'TOEIC', 'IELTS'];

const ManageCoursesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const isAdmin = user?.role === 'Admin';
  // Giáo viên mặc định chỉ xem khóa mình phụ trách
  const [scope, setScope] = useState('mine');
  const [assigningCourse, setAssigningCourse] = useState(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form Fields
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    level: 'A1',
    isPublished: true,
  });
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbnailPreview, setThumbnailPreview] = useState(null);

  // Kiểm tra phân quyền truy cập
  useEffect(() => {
    if (user && !['Admin', 'Teacher'].includes(user.role)) {
      toast.error('Bạn không có quyền truy cập trang quản trị này');
      navigate('/');
    }
  }, [user, navigate]);

  useEffect(() => {
    let isMounted = true;

    const loadCourses = async () => {
      try {
        const res = await courseService.getCourses({
          keyword,
          limit: 100, // Lấy toàn bộ để quản trị
          includeUnpublished: true,
          ...(!isAdmin && scope === 'mine' ? { mine: true } : {}),
        });
        if (isMounted) {
          setCourses(res.data || []);
          setSelectedIds([]);
        }
      } catch (err) {
        console.error('Fetch courses error:', err);
        if (isMounted) {
          toast.error('Không thể tải danh sách khóa học');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadCourses();

    return () => {
      isMounted = false;
    };
  }, [keyword, refreshTrigger, isAdmin, scope]);

  const manageableCourses = courses.filter((c) => c.can_manage !== false);

  const handleOpenCreateModal = () => {
    setEditingCourse(null);
    setFormData({
      title: '',
      description: '',
      level: 'A1',
      isPublished: true,
    });
    setThumbnailFile(null);
    setThumbnailPreview(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (course) => {
    setEditingCourse(course);
    setFormData({
      title: course.title || '',
      description: course.description || '',
      level: course.level || 'A1',
      isPublished: !!course.is_published,
    });
    setThumbnailFile(null);
    const backendBase = import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || 'http://localhost:5000';
    setThumbnailPreview(course.thumbnail_url ? `${backendBase}${course.thumbnail_url}` : null);
    setIsModalOpen(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Kích thước ảnh tối đa là 5MB');
        return;
      }
      setThumbnailFile(file);
      setThumbnailPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề khóa học');
      return;
    }

    setSubmitting(true);
    try {
      const data = new FormData();
      data.append('title', formData.title.trim());
      data.append('description', formData.description.trim());
      data.append('level', formData.level);
      data.append('isPublished', formData.isPublished);
      if (thumbnailFile) {
        data.append('thumbnail', thumbnailFile);
      }

      if (editingCourse) {
        await courseService.updateCourse(editingCourse.id, data);
        toast.success('Cập nhật khóa học thành công!');
      } else {
        await courseService.createCourse(data);
        toast.success('Thêm mới khóa học thành công!');
      }

      setIsModalOpen(false);
      setLoading(true);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Submit error:', err);
      toast.error(err.message || 'Thao tác không thành công');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSingle = async (id, title) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa khóa học "${title}"?`)) {
      return;
    }

    try {
      await courseService.deleteCourse(id);
      toast.success('Đã xóa khóa học thành công');
      setLoading(true);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Delete error:', err);
      toast.error(err.message || 'Xóa khóa học thất bại');
    }
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(manageableCourses.map((c) => c.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;

    if (!window.confirm(`Bạn có chắc chắn muốn xóa ${selectedIds.length} khóa học đã chọn? Hành động này không thể hoàn tác!`)) {
      return;
    }

    try {
      const res = await courseService.bulkDeleteCourses(selectedIds);
      toast.success(`Đã xóa thành công ${res.deletedCount || selectedIds.length} khóa học`);
      setLoading(true);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Bulk delete error:', err);
      toast.error(err.message || 'Xóa nhiều khóa học thất bại');
    }
  };

  const getThumbnailSrc = (thumbnailUrl) => {
    if (!thumbnailUrl) return null;
    if (thumbnailUrl.startsWith('http')) return thumbnailUrl;
    const backendBase = import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || 'http://localhost:5000';
    return `${backendBase}${thumbnailUrl}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Quản Trị Khóa Học
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {isAdmin
                ? 'Quản lý khóa học và phân công giáo viên phụ trách'
                : 'Bạn chỉ sửa được khóa học mình tạo hoặc được Admin phân công'}
            </p>
          </div>

          <div className="flex items-center space-x-3">
            {selectedIds.length > 0 && (
              <button
                onClick={handleBulkDelete}
                className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-medium text-sm rounded-xl transition shadow-xs cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xóa {selectedIds.length} mục đã chọn</span>
              </button>
            )}

            <button
              onClick={handleOpenCreateModal}
              className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium text-sm rounded-xl transition shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm khóa học mới</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm kiếm khóa học theo tiêu đề..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition"
            />
          </div>

          <div className="flex items-center gap-3 flex-wrap justify-end">
            {!isAdmin && (
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                {[
                  ['mine', 'Khóa của tôi'],
                  ['all', 'Tất cả'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => {
                      setLoading(true);
                      setScope(value);
                    }}
                    className={`px-3 py-1.5 rounded-md cursor-pointer ${
                      scope === value ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className="text-xs font-semibold text-slate-500 whitespace-nowrap">
              Tổng cộng: <span className="text-blue-600 font-bold">{courses.length}</span> khóa học
            </div>
          </div>
        </div>

        {/* Courses Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-2">
              <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
              <span className="text-sm text-slate-500">Đang tải danh sách...</span>
            </div>
          ) : courses.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-slate-500 text-sm">
                {!isAdmin && scope === 'mine'
                  ? 'Bạn chưa phụ trách khóa học nào. Hãy tạo khóa mới hoặc nhờ Admin phân công.'
                  : 'Chưa có khóa học nào được tạo.'}
              </p>
              <button
                onClick={handleOpenCreateModal}
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                + Bấm vào đây để tạo khóa học đầu tiên
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-700 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th scope="col" className="p-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === manageableCourses.length && manageableCourses.length > 0}
                        disabled={manageableCourses.length === 0}
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </th>
                    <th scope="col" className="px-4 py-3">Khóa học</th>
                    <th scope="col" className="px-4 py-3">Trình độ</th>
                    <th scope="col" className="px-4 py-3">Phụ trách</th>
                    <th scope="col" className="px-4 py-3">Bài học</th>
                    <th scope="col" className="px-4 py-3">Trạng thái</th>
                    <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {courses.map((course) => {
                    const isSelected = selectedIds.includes(course.id);
                    const canManage = course.can_manage !== false;
                    const teachers = course.teachers || [];
                    const thumb = getThumbnailSrc(course.thumbnail_url);

                    return (
                      <tr
                        key={course.id}
                        className={`hover:bg-slate-50/70 transition ${
                          isSelected ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <td className="p-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!canManage}
                            title={canManage ? undefined : 'Bạn không phụ trách khóa học này'}
                            onChange={() => handleToggleSelect(course.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3 flex items-center space-x-3">
                          <div className="w-12 h-10 rounded-lg bg-slate-100 overflow-hidden shrink-0 border border-slate-200 flex items-center justify-center">
                            {thumb ? (
                              <img src={thumb} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <BookOpen className="w-5 h-5 text-slate-400" />
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 line-clamp-1">
                              {course.title}
                            </div>
                            <div className="text-xs text-slate-400 line-clamp-1">
                              ID: #{course.id} &bull; {course.description || 'Chưa có mô tả'}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-bold text-xs px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md border border-slate-200">
                            {course.level}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {teachers.length === 0 ? (
                            <span className="text-xs font-semibold text-amber-700">Chưa phân công</span>
                          ) : (
                            <div className="flex flex-wrap gap-1 max-w-[14rem]">
                              {teachers.map((t) => (
                                <span
                                  key={t.id}
                                  title={`${t.email} · ${t.assignment === 'owner' ? 'Người tạo khóa' : 'Được phân công'}`}
                                  className={`text-xs px-2 py-0.5 rounded-md border truncate max-w-[10rem] ${
                                    t.id === user?.id
                                      ? 'bg-blue-50 border-blue-200 text-blue-700 font-semibold'
                                      : 'bg-slate-50 border-slate-200 text-slate-600'
                                  }`}
                                >
                                  {t.id === user?.id ? 'Bạn' : teacherName(t)}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium whitespace-nowrap">
                          {course.total_lessons || 0} bài
                        </td>
                        <td className="px-4 py-3">
                          {course.is_published ? (
                            <span className="inline-flex items-center space-x-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Xuất bản</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1 text-xs font-semibold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                              <AlertCircle className="w-3.5 h-3.5" />
                              <span>Bản nháp</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => navigate(`/admin/courses/${course.id}/lessons`)}
                            title={canManage ? 'Quản lý bài giảng khóa học' : 'Xem bài giảng (chỉ xem)'}
                            className="p-1.5 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <button
                              onClick={() => setAssigningCourse(course)}
                              title="Phân công giáo viên phụ trách"
                              className="p-1.5 text-slate-600 hover:text-violet-600 hover:bg-violet-50 rounded-lg transition cursor-pointer"
                            >
                              <UserPlus className="w-4 h-4" />
                            </button>
                          )}
                          {canManage ? (
                            <>
                              <button
                                onClick={() => handleOpenEditModal(course)}
                                title="Chỉnh sửa khóa học"
                                className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteSingle(course.id, course.title)}
                                title="Xóa khóa học"
                                className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <span
                              title="Bạn không phụ trách khóa học này nên chỉ xem được"
                              className="inline-flex p-1.5 text-slate-300 align-middle"
                            >
                              <Lock className="w-4 h-4" />
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {assigningCourse && (
        <AssignTeachersModal
          course={assigningCourse}
          onClose={() => setAssigningCourse(null)}
          onChanged={(teachers) =>
            setCourses((prev) => prev.map((c) => (c.id === assigningCourse.id ? { ...c, teachers } : c)))
          }
        />
      )}

      {/* Modal Thêm / Sửa Khóa học */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in duration-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingCourse ? 'Chỉnh Sửa Khóa Học' : 'Thêm Khóa Học Mới'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Tiêu đề */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Tiêu đề khóa học *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Ví dụ: Tiếng Anh Giao Tiếp A1 cho người mới bắt đầu"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {/* Trình độ */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Trình độ (Level)
                </label>
                <select
                  value={formData.level}
                  onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
                >
                  {LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              {/* Mô tả */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Mô tả khóa học
                </label>
                <textarea
                  rows="3"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Mô tả nội dung, mục tiêu đầu ra và đối tượng học viên..."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                ></textarea>
              </div>

              {/* Upload ảnh bìa */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Ảnh bìa khóa học (Tối đa 5MB)
                </label>
                <div className="flex items-center space-x-4">
                  {thumbnailPreview && (
                    <div className="w-16 h-12 rounded-lg border border-slate-200 overflow-hidden shrink-0">
                      <img src={thumbnailPreview} alt="" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <label className="flex-1 border border-dashed border-slate-300 rounded-xl p-3 flex items-center justify-center space-x-2 text-slate-600 hover:border-blue-500 hover:text-blue-600 cursor-pointer transition text-xs font-medium">
                    <Upload className="w-4 h-4" />
                    <span>{thumbnailFile ? thumbnailFile.name : 'Chọn file ảnh (JPG, PNG, WEBP)'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Xuất bản Checkbox */}
              <div className="flex items-center space-x-2 pt-2">
                <input
                  id="isPublished"
                  type="checkbox"
                  checked={formData.isPublished}
                  onChange={(e) => setFormData({ ...formData, isPublished: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <label htmlFor="isPublished" className="text-sm font-medium text-slate-700 cursor-pointer">
                  Xuất bản công khai (Học viên có thể tìm thấy và ghi danh)
                </label>
              </div>

              {/* Actions */}
              <div className="pt-4 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center space-x-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingCourse ? 'Lưu thay đổi' : 'Tạo khóa học'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageCoursesPage;
