import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  PenTool,
  Mic,
  Plus,
  Trash2,
  Edit2,
  Search,
  FileText,
  Award,
  CheckCircle2,
  Clock4,
  Eye,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import submissionService from '../services/submissionService';
import useAuth from '../hooks/useAuth';
import { getFullMediaUrl } from '../utils/audioUtils';

const SubmissionsListPage = () => {
  const { user } = useAuth();
  const isTeacherOrAdmin = user && ['Admin', 'Teacher'].includes(user.role);

  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Pagination
  const [keyword, setKeyword] = useState('');
  const [selectedSkill, setSelectedSkill] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Modals state
  const [detailSubmission, setDetailSubmission] = useState(null);
  const [editSubmission, setEditSubmission] = useState(null);
  const [editWritingContent, setEditWritingContent] = useState('');
  const [editAudioFile, setEditAudioFile] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal Chấm Điểm (Dành cho Giảng viên / Admin)
  const [gradeSubmission, setGradeSubmission] = useState(null);
  const [gradeScore, setGradeScore] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [savingGrade, setSavingGrade] = useState(false);

  // Tải danh sách bài nộp
  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      setLoading(true);
      try {
        const res = await submissionService.getSubmissions({
          page,
          limit: 10,
          keyword: keyword.trim() || undefined,
          submissionType: selectedSkill || undefined,
          status: selectedStatus || undefined
        });

        if (isMounted) {
          setSubmissions(res.data || []);
          if (res.pagination) {
            setTotalPages(res.pagination.totalPages || 1);
            setTotalCount(res.pagination.total || 0);
          }
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải danh sách bài nộp:', err);
          toast.error(err.message || 'Không thể tải danh sách bài nộp');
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
  }, [page, keyword, selectedSkill, selectedStatus, refreshTrigger]);

  // Xóa bài nộp
  const handleDelete = async (sub) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa bài nộp này khỏi hệ thống?')) return;

    try {
      await submissionService.deleteSubmission(sub.id);
      toast.success('Đã xóa bài nộp thành công');
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Không thể xóa bài nộp');
    }
  };

  // Mở modal sửa
  const handleOpenEdit = (sub) => {
    setEditSubmission(sub);
    setEditWritingContent(sub.writing_content || '');
    setEditAudioFile(null);
  };

  // Lưu chỉnh sửa
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editSubmission) return;

    setSavingEdit(true);
    try {
      if (editSubmission.submission_type === 'writing') {
        await submissionService.updateSubmission(editSubmission.id, {
          writingContent: editWritingContent
        });
      } else {
        const formData = new FormData();
        if (editAudioFile) {
          formData.append('audio', editAudioFile);
        }
        await submissionService.updateSubmission(editSubmission.id, formData);
      }

      toast.success('Cập nhật bài nộp thành công!');
      setEditSubmission(null);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Lỗi khi cập nhật bài nộp');
    } finally {
      setSavingEdit(false);
    }
  };

  // Mở modal chấm điểm
  const handleOpenGrade = (sub) => {
    setGradeSubmission(sub);
    setGradeScore(sub.score !== null ? String(sub.score) : '');
    setGradeFeedback(sub.feedback || '');
  };

  // Lưu chấm điểm
  const handleSaveGrade = async (e) => {
    e.preventDefault();
    if (!gradeSubmission) return;

    const num = parseFloat(gradeScore);
    if (isNaN(num) || num < 0 || num > 100) {
      toast.error('Điểm số phải từ 0 đến 100');
      return;
    }

    setSavingGrade(true);
    try {
      await submissionService.gradeSubmission(gradeSubmission.id, {
        score: num,
        feedback: gradeFeedback.trim()
      });
      toast.success('Đã chấm điểm bài nộp thành công! ⭐');
      setGradeSubmission(null);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Lỗi khi chấm điểm');
    } finally {
      setSavingGrade(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Quản Lý Bài Nộp Writing &amp; Speaking
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {isTeacherOrAdmin
                ? 'Khu vực quản lý và chấm điểm bài luận Writing, bài nói Speaking của học viên'
                : 'Theo dõi các bài viết và file thu âm đã nộp kèm nhận xét chi tiết từ giảng viên'}
            </p>
          </div>

          <Link
            to="/submissions/workspace"
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thực hành nộp bài mới</span>
          </Link>
        </div>

        {/* Khung Tìm kiếm & Bộ lọc */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo tên học viên, bài tập hoặc nội dung..."
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
            />
          </div>

          {/* Filter Skill */}
          <div className="w-full sm:w-44">
            <select
              value={selectedSkill}
              onChange={(e) => {
                setSelectedSkill(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
            >
              <option value="">Tất cả kỹ năng</option>
              <option value="writing">Writing (Bài viết)</option>
              <option value="speaking">Speaking (Bài nói)</option>
            </select>
          </div>

          {/* Filter Status */}
          <div className="w-full sm:w-44">
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="submitted">Chờ chấm điểm</option>
              <option value="graded">Đã có điểm</option>
            </select>
          </div>
        </div>

        {/* Bảng Dữ Liệu Bài Nộp */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <span className="text-xs text-slate-500 font-medium">Đang tải danh sách bài nộp...</span>
            </div>
          ) : submissions.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <FileText className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-700">Chưa có bài nộp nào</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Bấm vào nút &ldquo;Thực hành nộp bài mới&rdquo; để làm bài luận Writing hoặc thu âm Speaking.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <th className="p-3">Học viên</th>
                    <th className="p-3">Bài tập &amp; Kỹ năng</th>
                    <th className="p-3">Nội dung / Bản thu âm</th>
                    <th className="p-3">Trạng thái</th>
                    <th className="p-3">Điểm số</th>
                    <th className="p-3">Ngày nộp</th>
                    <th className="p-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submissions.map((sub) => {
                    const isWriting = sub.submission_type === 'writing';
                    const isOwner = user && sub.user_id === user.id;
                    const canEditOrDelete = sub.status === 'submitted' && (isOwner || isTeacherOrAdmin);
                    const formattedDate = new Date(sub.submitted_at).toLocaleString('vi-VN', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    });

                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/80 transition">
                        {/* Học viên */}
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{sub.learner_name}</div>
                          <div className="text-[11px] text-slate-400">{sub.learner_email}</div>
                        </td>

                        {/* Bài tập */}
                        <td className="p-3 max-w-[200px]">
                          <div className="font-semibold text-slate-800 line-clamp-1">
                            {sub.exercise_title}
                          </div>
                          <span
                            className={`inline-flex items-center space-x-1 mt-1 text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              isWriting
                                ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                : 'bg-purple-100 text-purple-800 border border-purple-200'
                            }`}
                          >
                            {isWriting ? <PenTool className="w-2.5 h-2.5" /> : <Mic className="w-2.5 h-2.5" />}
                            <span>{isWriting ? 'Writing' : 'Speaking'}</span>
                          </span>
                        </td>

                        {/* Content Preview */}
                        <td className="p-3 max-w-xs">
                          {isWriting ? (
                            <div>
                              <p className="text-slate-600 line-clamp-2 italic text-[11px]">
                                &ldquo;{sub.writing_content}&rdquo;
                              </p>
                              <span className="inline-block mt-1 text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono font-bold">
                                {sub.word_count} từ
                              </span>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <audio
                                controls
                                src={getFullMediaUrl(sub.speaking_audio_url)}
                                className="h-7 w-48"
                              >
                                Audio preview
                              </audio>
                              {sub.audio_duration_seconds > 0 && (
                                <span className="inline-block text-[10px] bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded font-mono font-bold">
                                  {sub.audio_duration_seconds}s
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Trạng thái */}
                        <td className="p-3">
                          {sub.status === 'graded' ? (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Đã chấm</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                              <Clock4 className="w-3 h-3" />
                              <span>Chờ chấm</span>
                            </span>
                          )}
                        </td>

                        {/* Điểm số */}
                        <td className="p-3 font-extrabold text-blue-600 text-sm">
                          {sub.score !== null ? `${sub.score} đ` : '—'}
                        </td>

                        {/* Ngày nộp */}
                        <td className="p-3 text-slate-400 text-[11px] whitespace-nowrap">
                          {formattedDate}
                        </td>

                        {/* Thao tác */}
                        <td className="p-3 text-right space-x-1 whitespace-nowrap">
                          {/* Xem chi tiết */}
                          <button
                            onClick={() => setDetailSubmission(sub)}
                            title="Xem chi tiết bài nộp"
                            className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Chấm điểm (Teacher / Admin) */}
                          {isTeacherOrAdmin && (
                            <button
                              onClick={() => handleOpenGrade(sub)}
                              title="Chấm điểm & phản hồi"
                              className="p-1.5 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                            >
                              <Award className="w-4 h-4" />
                            </button>
                          )}

                          {/* Sửa bài (khi chưa chấm) */}
                          {canEditOrDelete && (
                            <button
                              onClick={() => handleOpenEdit(sub)}
                              title="Sửa bài nộp"
                              className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}

                          {/* Xóa bài */}
                          {canEditOrDelete && (
                            <button
                              onClick={() => handleDelete(sub)}
                              title="Xóa bài nộp"
                              className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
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
            <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>
                Tổng cộng <strong>{totalCount}</strong> bài nộp &bull; Trang {page}/{totalPages}
              </span>

              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1.5 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-1.5 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />

      {/* MODAL XEM CHI TIẾT BÀI NỘP */}
      {detailSubmission && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-xl space-y-5 animate-scale-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                    detailSubmission.submission_type === 'writing'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-purple-100 text-purple-800'
                  }`}
                >
                  {detailSubmission.submission_type === 'writing' ? 'Writing' : 'Speaking'}
                </span>
                <h3 className="font-bold text-slate-900 text-base">
                  {detailSubmission.exercise_title}
                </h3>
              </div>
              <button
                onClick={() => setDetailSubmission(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-700">
              {/* Thông tin học viên & Đề bài */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
                <div className="flex justify-between text-slate-500">
                  <span>Học viên: <strong className="text-slate-800">{detailSubmission.learner_name}</strong></span>
                  <span>Email: {detailSubmission.learner_email}</span>
                </div>
                {detailSubmission.exercise_description && (
                  <div className="pt-2 border-t border-slate-200 text-slate-600 font-medium">
                    <span className="font-bold block text-slate-800 mb-0.5">Yêu cầu đề bài:</span>
                    {detailSubmission.exercise_description}
                  </div>
                )}
              </div>

              {/* Nội dung bài nộp */}
              {detailSubmission.submission_type === 'writing' ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">Nội dung bài viết:</span>
                    <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-bold font-mono">
                      {detailSubmission.word_count} từ
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 font-serif text-slate-800 leading-relaxed whitespace-pre-line text-sm max-h-72 overflow-y-auto">
                    {detailSubmission.writing_content}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <span className="font-bold text-slate-800 block">Bản thu âm bài nói Speaking:</span>
                  <div className="bg-purple-50/70 border border-purple-200 rounded-2xl p-4 flex items-center justify-between">
                    <audio
                      controls
                      src={getFullMediaUrl(detailSubmission.speaking_audio_url)}
                      className="w-full"
                    >
                      Audio playback
                    </audio>
                  </div>
                </div>
              )}

              {/* Điểm & Nhận xét của giảng viên */}
              {detailSubmission.status === 'graded' ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-900 flex items-center space-x-1.5">
                      <Award className="w-4 h-4 text-emerald-600" />
                      <span>Đánh giá từ Giảng viên</span>
                    </span>
                    <span className="text-lg font-black text-emerald-700">
                      {detailSubmission.score} / 100 điểm
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed pl-5 font-medium">
                    {detailSubmission.feedback || 'Không có nhận xét bổ sung.'}
                  </p>
                </div>
              ) : (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 font-medium text-center">
                  Bài nộp đang chờ giảng viên đánh giá và chấm điểm.
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDetailSubmission(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CHỈNH SỬA BÀI NỘP */}
      {editSubmission && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl space-y-4 animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                Chỉnh sửa bài nộp #{editSubmission.id}
              </h3>
              <button
                onClick={() => setEditSubmission(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              {editSubmission.submission_type === 'writing' ? (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Cập nhật nội dung bài viết
                  </label>
                  <textarea
                    rows="8"
                    required
                    value={editWritingContent}
                    onChange={(e) => setEditWritingContent(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-serif text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tải lên file âm thanh mới (.webm, .mp3, .wav)
                  </label>
                  <input
                    type="file"
                    accept="audio/*,.webm,.mp3,.wav,.ogg"
                    required
                    onChange={(e) => setEditAudioFile(e.target.files[0] || null)}
                    className="w-full text-xs text-slate-500 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-purple-100 file:text-purple-700 file:font-bold hover:file:bg-purple-200 cursor-pointer border border-dashed border-slate-300 rounded-xl p-3"
                  />
                </div>
              )}

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditSubmission(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center space-x-1.5"
                >
                  {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Lưu thay đổi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CHẤM ĐIỂM (GIẢNG VIÊN / ADMIN) */}
      {gradeSubmission && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4 animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <Award className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-base">Chấm điểm bài nộp</h3>
              </div>
              <button
                onClick={() => setGradeSubmission(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGrade} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Điểm số (Thang điểm 0 - 100) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  required
                  placeholder="ví dụ: 85.5"
                  value={gradeScore}
                  onChange={(e) => setGradeScore(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nhận xét &amp; Phản hồi chi tiết của Giảng viên
                </label>
                <textarea
                  rows="4"
                  placeholder="Góp ý về từ vựng, ngữ pháp, phát âm, độ lưu loát hoặc cấu trúc bài viết..."
                  value={gradeFeedback}
                  onChange={(e) => setGradeFeedback(e.target.value)}
                  className="w-full p-3 border border-slate-200 rounded-xl leading-relaxed text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setGradeSubmission(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingGrade}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center space-x-1.5"
                >
                  {savingGrade && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Lưu điểm số</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SubmissionsListPage;
