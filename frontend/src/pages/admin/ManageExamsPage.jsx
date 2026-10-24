import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Plus,
  Trash2,
  Edit2,
  Search,
  FileQuestion,
  Clock,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Shuffle
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import examService from '../../services/examService';

const EXAM_TYPE_OPTIONS = [
  { value: 'placement_test', label: 'Kiểm tra đầu vào (Placement Test)' },
  { value: 'mock_toeic', label: 'Đề thi thử TOEIC (Mock TOEIC)' },
  { value: 'course_final', label: 'Kiểm tra kết khóa (Course Final)' }
];

const ManageExamsPage = () => {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Pagination
  const [keyword, setKeyword] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Modal Thêm / Sửa Đề Thi
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    exam_type: 'placement_test',
    duration_minutes: 45,
    total_questions: 10,
    pass_score: 50,
    is_published: true,
    autoRandom: true,
    selectedQuestionIds: []
  });

  // Question Bank list for manual picking
  const [questionBank, setQuestionBank] = useState([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Tải danh sách đề thi
  useEffect(() => {
    let isMounted = true;

    const loadExams = async () => {
      setLoading(true);
      try {
        const res = await examService.getExams({
          page,
          limit: 10,
          keyword: keyword.trim() || undefined,
          exam_type: selectedType || undefined
        });

        if (isMounted) {
          setExams(res.data || []);
          if (res.pagination) {
            setTotalPages(res.pagination.totalPages || 1);
            setTotalCount(res.pagination.total || 0);
          }
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải danh sách đề thi:', err);
          toast.error(err.message || 'Không thể tải danh sách đề thi');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadExams();

    return () => {
      isMounted = false;
    };
  }, [page, keyword, selectedType, refreshTrigger]);

  // Tải ngân hàng câu hỏi khi mở modal
  const loadQuestionBank = async () => {
    setLoadingQuestions(true);
    try {
      const res = await examService.getQuestions({ limit: 50 });
      setQuestionBank(res.data || []);
    } catch (err) {
      console.warn('Lỗi tải ngân hàng câu hỏi:', err);
    } finally {
      setLoadingQuestions(false);
    }
  };

  // Mở modal tạo mới
  const handleOpenCreateModal = () => {
    setEditingExam(null);
    setFormData({
      title: '',
      description: '',
      exam_type: 'placement_test',
      duration_minutes: 45,
      total_questions: 10,
      pass_score: 50,
      is_published: true,
      autoRandom: true,
      selectedQuestionIds: []
    });
    loadQuestionBank();
    setIsModalOpen(true);
  };

  // Mở modal chỉnh sửa
  const handleOpenEditModal = async (exam) => {
    setEditingExam(exam);
    loadQuestionBank();

    try {
      const detailRes = await examService.getExamById(exam.id);
      const detail = detailRes.data || detailRes;
      const existingQuestionIds = (detail.questions || []).map((q) => q.id);

      setFormData({
        title: exam.title || '',
        description: exam.description || '',
        exam_type: exam.exam_type || 'placement_test',
        duration_minutes: exam.duration_minutes || 45,
        total_questions: exam.total_questions || existingQuestionIds.length || 10,
        pass_score: exam.pass_score || 50,
        is_published: !!exam.is_published,
        autoRandom: false,
        selectedQuestionIds: existingQuestionIds
      });
    } catch {
      setFormData({
        title: exam.title || '',
        description: exam.description || '',
        exam_type: exam.exam_type || 'placement_test',
        duration_minutes: exam.duration_minutes || 45,
        total_questions: exam.total_questions || 10,
        pass_score: exam.pass_score || 50,
        is_published: !!exam.is_published,
        autoRandom: false,
        selectedQuestionIds: []
      });
    }

    setIsModalOpen(true);
  };

  // Lưu Form Thêm / Sửa
  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề đề thi');
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        exam_type: formData.exam_type,
        duration_minutes: Number(formData.duration_minutes),
        total_questions: Number(formData.total_questions),
        pass_score: Number(formData.pass_score),
        is_published: formData.is_published ? 1 : 0
      };

      if (!editingExam) {
        if (formData.autoRandom) {
          payload.randomConfig = {
            total_questions: Number(formData.total_questions)
          };
        } else {
          payload.questionIds = formData.selectedQuestionIds;
        }
        await examService.createExam(payload);
        toast.success('Tạo đề thi mới thành công!');
      } else {
        if (formData.selectedQuestionIds.length > 0) {
          payload.questionIds = formData.selectedQuestionIds;
        }
        await examService.updateExam(editingExam.id, payload);
        toast.success('Cập nhật đề thi thành công!');
      }

      setIsModalOpen(false);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Lưu đề thi thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  // Xóa đề thi
  const handleDeleteExam = async (id, title) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa đề thi "${title}" khỏi hệ thống?`)) return;

    try {
      await examService.deleteExam(id);
      toast.success('Xóa đề thi thành công!');
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Không thể xóa đề thi');
    }
  };

  // Chọn câu hỏi thủ công
  const handleToggleQuestionSelect = (qId) => {
    setFormData((prev) => {
      const ids = prev.selectedQuestionIds.includes(qId)
        ? prev.selectedQuestionIds.filter((id) => id !== qId)
        : [...prev.selectedQuestionIds, qId];
      return {
        ...prev,
        selectedQuestionIds: ids,
        total_questions: ids.length > 0 ? ids.length : prev.total_questions
      };
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Quản Trị Đề Thi & Kiểm Tra Đầu Vào
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Thiết lập bộ đề thi thử TOEIC, bài kiểm tra xếp lớp CEFR và rút trích ngẫu nhiên từ ngân hàng câu hỏi
            </p>
          </div>

          <button
            onClick={handleOpenCreateModal}
            className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo đề thi mới</span>
          </button>
        </div>

        {/* Khung tìm kiếm & lọc */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo tiêu đề đề thi..."
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
            />
          </div>

          <div className="w-full sm:w-64">
            <select
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value);
                setPage(1);
              }}
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
            >
              <option value="">Tất cả loại đề</option>
              {EXAM_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Bảng Dữ Liệu Đề Thi */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <span className="text-xs text-slate-500 font-medium">Đang tải danh sách đề thi...</span>
            </div>
          ) : exams.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <FileQuestion className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-700">Chưa có đề thi nào</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Bấm vào nút &ldquo;Tạo đề thi mới&rdquo; để thiết lập bài kiểm tra cho học viên.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <th className="p-3 w-12 text-center">#</th>
                    <th className="p-3">Tên đề thi</th>
                    <th className="p-3">Loại đề thi</th>
                    <th className="p-3">Thời gian</th>
                    <th className="p-3">Số câu hỏi</th>
                    <th className="p-3">Điểm sàn</th>
                    <th className="p-3">Trạng thái</th>
                    <th className="p-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {exams.map((exam) => {
                    const typeLabel =
                      EXAM_TYPE_OPTIONS.find((t) => t.value === exam.exam_type)?.label ||
                      exam.exam_type;

                    return (
                      <tr key={exam.id} className="hover:bg-slate-50/80 transition">
                        <td className="p-3 text-center text-slate-400 font-mono font-bold">
                          {exam.id}
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-slate-900 text-sm">{exam.title}</div>
                          {exam.description && (
                            <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                              {exam.description}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 font-semibold border border-blue-200 text-[11px]">
                            {typeLabel}
                          </span>
                        </td>
                        <td className="p-3 text-slate-700 font-medium">
                          <div className="flex items-center space-x-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{exam.duration_minutes} phút</span>
                          </div>
                        </td>
                        <td className="p-3 font-semibold text-slate-800">
                          {exam.total_questions} câu
                        </td>
                        <td className="p-3 text-amber-600 font-bold">
                          {exam.pass_score || 0} đ
                        </td>
                        <td className="p-3">
                          {exam.is_published ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Đã phát hành
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                              Bản nháp
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-right space-x-1">
                          <button
                            onClick={() => handleOpenEditModal(exam)}
                            title="Sửa đề thi"
                            className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteExam(exam.id, exam.title)}
                            title="Xóa đề thi"
                            className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>
                Tổng cộng <strong>{totalCount}</strong> đề thi &bull; Trang {page}/{totalPages}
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

      {/* MODAL THÊM / SỬA ĐỀ THI */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-xl space-y-5 animate-scale-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingExam ? 'Chỉnh Sửa Đề Thi' : 'Tạo Đề Thi Mới'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
              {/* Tiêu đề */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tiêu đề đề thi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="ví dụ: Đề thi thử TOEIC Format mới 2026 - Đề số 1"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-medium"
                />
              </div>

              {/* Loại đề thi & Thời lượng */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Loại đề thi</label>
                  <select
                    value={formData.exam_type}
                    onChange={(e) => setFormData({ ...formData, exam_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  >
                    {EXAM_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Thời lượng làm bài (phút)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="180"
                    required
                    value={formData.duration_minutes}
                    onChange={(e) =>
                      setFormData({ ...formData, duration_minutes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Số câu hỏi & Điểm sàn */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tổng số câu hỏi mục tiêu
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    required
                    value={formData.total_questions}
                    onChange={(e) =>
                      setFormData({ ...formData, total_questions: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Điểm sàn đạt yêu cầu (Pass score)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="990"
                    value={formData.pass_score}
                    onChange={(e) =>
                      setFormData({ ...formData, pass_score: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Mô tả */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mô tả kỳ thi</label>
                <textarea
                  rows="2"
                  placeholder="Ghi chú thêm về kỳ thi, cấu trúc phần nghe và đọc..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                />
              </div>

              {/* Checkbox Phát hành */}
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="is_published"
                  checked={formData.is_published}
                  onChange={(e) => setFormData({ ...formData, is_published: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <label htmlFor="is_published" className="font-semibold text-slate-700 cursor-pointer">
                  Công khai đề thi cho học viên làm bài
                </label>
              </div>

              {/* Chọn chế độ thêm câu hỏi (Nếu là tạo mới) */}
              {!editingExam && (
                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <span className="block font-bold text-slate-800">Cơ chế nạp câu hỏi:</span>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, autoRandom: true })}
                      className={`p-3 rounded-2xl border text-left flex items-start space-x-2 cursor-pointer transition ${
                        formData.autoRandom
                          ? 'border-blue-500 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Shuffle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-xs">Rút trích tự động</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Hệ thống tự động chọn ngẫu nhiên {formData.total_questions} câu từ ngân hàng
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, autoRandom: false })}
                      className={`p-3 rounded-2xl border text-left flex items-start space-x-2 cursor-pointer transition ${
                        !formData.autoRandom
                          ? 'border-blue-500 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <HelpCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-xs">Chọn câu hỏi thủ công</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Tự chọn từng câu cụ thể trong ngân hàng đề thi
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Danh sách chọn câu hỏi thủ công (nếu autoRandom = false) */}
              {!formData.autoRandom && (
                <div className="border border-slate-200 rounded-2xl p-3 space-y-2 max-h-48 overflow-y-auto">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                    <span>Chọn câu hỏi ({formData.selectedQuestionIds.length} đã chọn):</span>
                    {loadingQuestions && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />}
                  </div>

                  {questionBank.map((q) => {
                    const isSelected = formData.selectedQuestionIds.includes(q.id);

                    return (
                      <div
                        key={q.id}
                        onClick={() => handleToggleQuestionSelect(q.id)}
                        className={`p-2 rounded-xl border flex items-center space-x-2 cursor-pointer transition text-xs ${
                          isSelected
                            ? 'bg-blue-50 border-blue-400 font-semibold'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}} // Controlled by div click
                          className="rounded border-slate-300 text-blue-600 pointer-events-none"
                        />
                        <span className="text-slate-400 font-mono">#{q.id}</span>
                        <span className="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded text-[10px]">
                          Part {q.toeic_part}
                        </span>
                        <span className="truncate flex-1 text-slate-800">{q.question_text}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50 transition cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer flex items-center space-x-1.5"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingExam ? 'Lưu thay đổi' : 'Tạo đề thi'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageExamsPage;
