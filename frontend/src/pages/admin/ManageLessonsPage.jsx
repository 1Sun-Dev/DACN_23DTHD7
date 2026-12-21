import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Plus,
  Trash2,
  Edit2,
  ArrowLeft,
  X,
  Video,
  Volume2,
  FileText,
  Loader2,
  Layers,
  Lock
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import lessonService from '../../services/lessonService';
import courseService from '../../services/courseService';
import useAuth from '../../hooks/useAuth';

const ManageLessonsPage = () => {
  const { courseId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [course, setCourse] = useState(null);
  // Chưa tải xong coi như chưa có quyền; backend vẫn chặn nếu gọi thẳng API
  const canManage = course?.can_manage === true;
  const [lessons, setLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form Fields
  const [formData, setFormData] = useState({
    title: '',
    contentHtml: '',
    transcript: '',
    durationSeconds: 0,
    orderIndex: 1,
  });
  const [videoFile, setVideoFile] = useState(null);
  const [audioFile, setAudioFile] = useState(null);
  const [attachmentFile, setAttachmentFile] = useState(null);

  // Check role
  useEffect(() => {
    if (user && !['Admin', 'Teacher'].includes(user.role)) {
      toast.error('Bạn không có quyền truy cập trang quản trị bài giảng');
      navigate('/');
    }
  }, [user, navigate]);

  // Load course details and lessons
  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      try {
        const [c, l] = await Promise.all([
          courseService.getCourseById(courseId),
          lessonService.getLessonsByCourse(courseId)
        ]);

        if (isMounted) {
          setCourse(c);
          setLessons(l || []);
          setSelectedIds([]);
        }
      } catch (err) {
        console.error('Fetch lessons error:', err);
        if (isMounted) {
          toast.error('Không thể tải danh sách bài giảng');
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
  }, [courseId, refreshTrigger]);

  const handleOpenCreateModal = () => {
    setEditingLesson(null);
    setFormData({
      title: '',
      contentHtml: '',
      transcript: '',
      durationSeconds: 0,
      orderIndex: lessons.length + 1,
    });
    setVideoFile(null);
    setAudioFile(null);
    setAttachmentFile(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (l) => {
    setEditingLesson(l);
    setFormData({
      title: l.title || '',
      contentHtml: l.content_html || '',
      transcript: l.transcript || '',
      durationSeconds: l.duration_seconds || 0,
      orderIndex: l.order_index || 1,
    });
    setVideoFile(null);
    setAudioFile(null);
    setAttachmentFile(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề bài giảng');
      return;
    }

    setSubmitting(true);
    try {
      const data = new FormData();
      data.append('courseId', courseId);
      data.append('title', formData.title.trim());
      data.append('contentHtml', formData.contentHtml.trim());
      data.append('transcript', formData.transcript.trim());
      data.append('durationSeconds', formData.durationSeconds);
      data.append('orderIndex', formData.orderIndex);

      if (videoFile) data.append('video', videoFile);
      if (audioFile) data.append('audio', audioFile);
      if (attachmentFile) data.append('attachment', attachmentFile);

      if (editingLesson) {
        await lessonService.updateLesson(editingLesson.id, data);
        toast.success('Cập nhật bài giảng thành công!');
      } else {
        await lessonService.createLesson(data);
        toast.success('Thêm bài giảng mới thành công!');
      }

      setIsModalOpen(false);
      setLoading(true);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Submit lesson error:', err);
      toast.error(err.message || 'Thao tác không thành công');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSingle = async (id, title) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa bài giảng "${title}"?`)) {
      return;
    }

    try {
      await lessonService.deleteLesson(id);
      toast.success('Đã xóa bài giảng thành công');
      setLoading(true);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Delete error:', err);
      toast.error(err.message || 'Xóa bài giảng thất bại');
    }
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(lessons.map((l) => l.id));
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

    if (!window.confirm(`Bạn có chắc chắn muốn xóa ${selectedIds.length} bài giảng đã chọn?`)) {
      return;
    }

    try {
      const res = await lessonService.bulkDeleteLessons(selectedIds);
      toast.success(`Đã xóa thành công ${res.deletedCount || selectedIds.length} bài giảng`);
      setLoading(true);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Bulk delete error:', err);
      toast.error(err.message || 'Xóa nhiều bài giảng thất bại');
    }
  };

  const formatDuration = (seconds) => {
    if (!seconds) return '0p';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s > 0 ? `${m}p ${s}s` : `${m}p`;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {/* Header Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              to="/admin/courses"
              className="inline-flex items-center space-x-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại Quản trị Khóa học</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Quản Lý Bài Giảng: {course?.title || 'Đang tải...'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Trình độ: <span className="font-semibold text-blue-600">{course?.level}</span> &bull; Tổng số bài giảng: {lessons.length} bài
            </p>
            {course && !canManage && (
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                <Lock className="w-3.5 h-3.5" />
                Chỉ xem: bạn không phụ trách khóa học này
              </p>
            )}
          </div>

          <div className={`flex items-center space-x-3 ${canManage ? '' : 'hidden'}`}>
            {selectedIds.length > 0 && (
              <button
                onClick={handleBulkDelete}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs rounded-xl transition shadow-xs cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xóa {selectedIds.length} bài đã chọn</span>
              </button>
            )}

            <button
              onClick={handleOpenCreateModal}
              className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium text-sm rounded-xl transition shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm bài giảng mới</span>
            </button>
          </div>
        </div>

        {/* Table of Lessons */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-2">
              <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
              <span className="text-sm text-slate-500">Đang tải danh sách bài giảng...</span>
            </div>
          ) : lessons.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <Layers className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-slate-500 text-sm">Khóa học này chưa có bài giảng nào.</p>
              {canManage && <button
                onClick={handleOpenCreateModal}
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                + Bấm vào đây để thêm bài giảng đầu tiên
              </button>}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-700 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th scope="col" className="p-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === lessons.length && lessons.length > 0}
                        disabled={!canManage}
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </th>
                    <th scope="col" className="px-4 py-3 w-16">Thứ tự</th>
                    <th scope="col" className="px-4 py-3">Tiêu đề bài giảng</th>
                    <th scope="col" className="px-4 py-3">Đa phương tiện</th>
                    <th scope="col" className="px-4 py-3">Thời lượng</th>
                    <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lessons.map((lesson) => {
                    const isSelected = selectedIds.includes(lesson.id);

                    return (
                      <tr
                        key={lesson.id}
                        className={`hover:bg-slate-50/70 transition ${
                          isSelected ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <td className="p-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!canManage}
                            onChange={() => handleToggleSelect(lesson.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-500">
                          #{lesson.order_index}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {lesson.title}
                          </div>
                          <div className="text-xs text-slate-400">
                            {lesson.topic_title ? `Chủ đề: ${lesson.topic_title}` : 'Bài học chung'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center space-x-2 text-xs">
                            {lesson.video_url && (
                              <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg" title="Có Video">
                                <Video className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {lesson.audio_url && (
                              <span className="p-1.5 bg-purple-50 text-purple-600 rounded-lg" title="Có Audio">
                                <Volume2 className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {lesson.attachment_url && (
                              <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg" title="Có Tài liệu">
                                <FileText className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {formatDuration(lesson.duration_seconds)}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          <Link
                            to={`/courses/${courseId}/lessons/${lesson.id}`}
                            className="inline-block p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                            title="Xem giao diện học viên"
                          >
                            <FileText className="w-4 h-4" />
                          </Link>
                          {canManage && (
                            <>
                              <button
                                onClick={() => handleOpenEditModal(lesson)}
                                className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                                title="Sửa bài giảng"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteSingle(lesson.id, lesson.title)}
                                className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                title="Xóa bài giảng"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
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

      {/* Modal Thêm / Sửa Bài giảng */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <h3 className="text-lg font-bold text-slate-900">
                {editingLesson ? 'Chỉnh Sửa Bài Giảng' : 'Thêm Bài Giảng Mới'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Tiêu đề bài giảng *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Ví dụ: Bài 1: Phát âm nguyên âm đơn trong tiếng Anh"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Thứ tự sắp xếp (Order Index)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.orderIndex}
                    onChange={(e) => setFormData({ ...formData, orderIndex: parseInt(e.target.value, 10) || 1 })}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Thời lượng (giây)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.durationSeconds}
                    onChange={(e) => setFormData({ ...formData, durationSeconds: parseInt(e.target.value, 10) || 0 })}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Upload Files Section */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <span className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Tải Lên Tệp Đa Phương Tiện &amp; Tài Liệu (Tối đa 100MB)
                </span>

                {/* Video */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tệp Video (MP4, WEBM, MKV)
                  </label>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/mkv,video/mov"
                    onChange={(e) => setVideoFile(e.target.files[0] || null)}
                    className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                  />
                </div>

                {/* Audio */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tệp Audio Luyện Nghe (MP3, WAV, M4A)
                  </label>
                  <input
                    type="file"
                    accept="audio/mp3,audio/wav,audio/m4a,audio/ogg"
                    onChange={(e) => setAudioFile(e.target.files[0] || null)}
                    className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100 cursor-pointer"
                  />
                </div>

                {/* Attachment */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tài Liệu Đính Kèm (PDF, DOC, DOCX, PPT)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
                    onChange={(e) => setAttachmentFile(e.target.files[0] || null)}
                    className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
                  />
                </div>
              </div>

              {/* Nội dung ngữ pháp HTML */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Nội dung bài học &amp; Ngữ pháp (HTML hoặc văn bản)
                </label>
                <textarea
                  rows="4"
                  value={formData.contentHtml}
                  onChange={(e) => setFormData({ ...formData, contentHtml: e.target.value })}
                  placeholder="Ví dụ: <h3>1. Công thức</h3><p>S + V + O...</p>"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                ></textarea>
              </div>

              {/* Phụ đề song ngữ Transcript */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Phụ đề song ngữ (Transcript - định dạng [mm:ss] Nội dung)
                </label>
                <textarea
                  rows="4"
                  value={formData.transcript}
                  onChange={(e) => setFormData({ ...formData, transcript: e.target.value })}
                  placeholder="[00:00] Hello everyone / Xin chào các bạn&#10;[00:15] Today we learn grammar / Hôm nay chúng ta học ngữ pháp"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                ></textarea>
              </div>

              <div className="pt-4 flex items-center justify-end space-x-3 border-t border-slate-100">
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
                  <span>{editingLesson ? 'Lưu thay đổi' : 'Thêm bài giảng'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageLessonsPage;
