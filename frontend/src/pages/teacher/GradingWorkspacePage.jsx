import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Award,
  CheckCircle2,
  Clock4,
  Edit2,
  Trash2,
  Search,
  PenTool,
  Mic,
  Loader2,
  Save,
  X,
  Volume2,
  ChevronLeft,
  ChevronRight,
  TrendingUp
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import gradeService from '../../services/gradeService';
import submissionService from '../../services/submissionService';
import { getFullMediaUrl } from '../../utils/audioUtils';

const GradingWorkspacePage = () => {
  // Tabs: 'pending' (Chờ chấm), 'graded' (Bảng điểm đã chấm), 'averages' (Điểm TB học viên)
  const [activeTab, setActiveTab] = useState('pending');

  // --- State Tab 1: Bài nộp chờ chấm ---
  const [pendingList, setPendingList] = useState([]);
  const [loadingPending, setLoadingPending] = useState(true);

  // Modal Chấm điểm
  const [gradingSubmission, setGradingSubmission] = useState(null);
  const [grammarScore, setGrammarScore] = useState('');
  const [vocabScore, setVocabScore] = useState('');
  const [fluencyScore, setFluencyScore] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [submittingGrade, setSubmittingGrade] = useState(false);

  // --- State Tab 2: Bảng điểm đã chấm ---
  const [gradedList, setGradedList] = useState([]);
  const [loadingGraded, setLoadingGraded] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [selectedSkill, setSelectedSkill] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Chế độ sửa điểm hàng loạt (Bulk Edit Mode)
  const [isBulkEditMode, setIsBulkEditMode] = useState(false);
  const [bulkEditRows, setBulkEditRows] = useState({});
  const [savingBulk, setSavingBulk] = useState(false);

  // Modal Sửa điểm đơn lẻ
  const [editingGrade, setEditingGrade] = useState(null);
  const [editGrammar, setEditGrammar] = useState('');
  const [editVocab, setEditVocab] = useState('');
  const [editFluency, setEditFluency] = useState('');
  const [editFeedback, setEditFeedback] = useState('');
  const [savingSingleEdit, setSavingSingleEdit] = useState(false);

  // --- State Tab 3: Điểm trung bình học viên ---
  const [averagesList, setAveragesList] = useState([]);
  const [loadingAverages, setLoadingAverages] = useState(true);
  const [averagesKeyword, setAveragesKeyword] = useState('');

  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // 1. Tải danh sách bài nộp chờ chấm (Tab 1)
  useEffect(() => {
    let isMounted = true;
    if (activeTab !== 'pending') return;

    const loadPending = async () => {
      setLoadingPending(true);
      try {
        const res = await submissionService.getSubmissions({ status: 'submitted', limit: 20 });
        if (isMounted) {
          setPendingList(res.data || []);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải bài chờ chấm:', err);
        }
      } finally {
        if (isMounted) {
          setLoadingPending(false);
        }
      }
    };

    loadPending();

    return () => {
      isMounted = false;
    };
  }, [activeTab, refreshTrigger]);

  // 2. Tải bảng điểm đã chấm (Tab 2)
  useEffect(() => {
    let isMounted = true;
    if (activeTab !== 'graded') return;

    const loadGraded = async () => {
      setLoadingGraded(true);
      try {
        const res = await gradeService.getGrades({
          page,
          limit: 10,
          keyword: keyword.trim() || undefined,
          submissionType: selectedSkill || undefined
        });
        if (isMounted) {
          const items = res.data || [];
          setGradedList(items);
          if (res.pagination) {
            setTotalPages(res.pagination.totalPages || 1);
            setTotalCount(res.pagination.total || 0);
          }
          // Khởi tạo map cho bulk edit
          const initialBulk = {};
          items.forEach((item) => {
            initialBulk[item.id] = {
              grammar_score: item.grammar_score,
              vocabulary_score: item.vocabulary_score,
              fluency_coherence_score: item.fluency_coherence_score,
              teacher_feedback: item.teacher_feedback || ''
            };
          });
          setBulkEditRows(initialBulk);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải bảng điểm:', err);
        }
      } finally {
        if (isMounted) {
          setLoadingGraded(false);
        }
      }
    };

    loadGraded();

    return () => {
      isMounted = false;
    };
  }, [activeTab, page, keyword, selectedSkill, refreshTrigger]);

  // 3. Tải danh sách điểm trung bình học viên (Tab 3)
  useEffect(() => {
    let isMounted = true;
    if (activeTab !== 'averages') return;

    const loadAverages = async () => {
      setLoadingAverages(true);
      try {
        const res = await gradeService.getAllLearnersAverages({
          keyword: averagesKeyword.trim() || undefined,
          limit: 30
        });
        if (isMounted) {
          setAveragesList(res.data || []);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải điểm trung bình:', err);
        }
      } finally {
        if (isMounted) {
          setLoadingAverages(false);
        }
      }
    };

    loadAverages();

    return () => {
      isMounted = false;
    };
  }, [activeTab, averagesKeyword, refreshTrigger]);

  // Mở modal chấm điểm cho 1 bài chờ chấm
  const handleOpenGrading = (sub) => {
    setGradingSubmission(sub);
    setGrammarScore('80');
    setVocabScore('80');
    setFluencyScore('80');
    setFeedbackText('');
  };

  // Tính điểm tổng preview
  const previewTotal = (g, v, f) => {
    const numG = Number(g) || 0;
    const numV = Number(v) || 0;
    const numF = Number(f) || 0;
    return ((numG + numV + numF) / 3).toFixed(2);
  };

  // Lưu chấm điểm
  const handleSaveGrading = async (e) => {
    e.preventDefault();
    if (!gradingSubmission) return;

    setSubmittingGrade(true);
    try {
      await gradeService.gradeSubmission({
        submission_id: gradingSubmission.id,
        grammar_score: Number(grammarScore),
        vocabulary_score: Number(vocabScore),
        fluency_coherence_score: Number(fluencyScore),
        teacher_feedback: feedbackText.trim()
      });

      toast.success('Đã chấm điểm bài nộp thành công! 🎉');
      setGradingSubmission(null);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Lỗi khi chấm điểm');
    } finally {
      setSubmittingGrade(false);
    }
  };

  // Mở modal sửa điểm đơn lẻ
  const handleOpenEditGrade = (grade) => {
    setEditingGrade(grade);
    setEditGrammar(String(grade.grammar_score));
    setEditVocab(String(grade.vocabulary_score));
    setEditFluency(String(grade.fluency_coherence_score));
    setEditFeedback(grade.teacher_feedback || '');
  };

  // Lưu sửa điểm đơn lẻ
  const handleSaveSingleEdit = async (e) => {
    e.preventDefault();
    if (!editingGrade) return;

    setSavingSingleEdit(true);
    try {
      await gradeService.updateGrade(editingGrade.id, {
        grammar_score: Number(editGrammar),
        vocabulary_score: Number(editVocab),
        fluency_coherence_score: Number(editFluency),
        teacher_feedback: editFeedback.trim()
      });

      toast.success('Cập nhật điểm thành công!');
      setEditingGrade(null);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Lỗi khi sửa điểm');
    } finally {
      setSavingSingleEdit(false);
    }
  };

  // Lưu sửa điểm hàng loạt (Bulk Update)
  const handleSaveBulkUpdate = async () => {
    const payload = Object.entries(bulkEditRows).map(([id, row]) => ({
      id: Number(id),
      grammar_score: Number(row.grammar_score) || 0,
      vocabulary_score: Number(row.vocabulary_score) || 0,
      fluency_coherence_score: Number(row.fluency_coherence_score) || 0,
      teacher_feedback: row.teacher_feedback || ''
    }));

    setSavingBulk(true);
    try {
      const res = await gradeService.bulkUpdateGrades(payload);
      toast.success(`Đã cập nhật hàng loạt thành công ${res.updatedCount || payload.length} bài nộp! ✨`);
      setIsBulkEditMode(false);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Lỗi khi cập nhật hàng loạt');
    } finally {
      setSavingBulk(false);
    }
  };

  // Xóa điểm bài nộp
  const handleDeleteGrade = async (gradeId) => {
    if (!window.confirm('Bạn có chắc muốn xóa điểm này? Trạng thái bài nộp sẽ trở về chờ chấm.')) return;

    try {
      await gradeService.deleteGrade(gradeId);
      toast.success('Đã xóa điểm thành công và khôi phục bài nộp về chờ chấm');
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Lỗi khi xóa điểm');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center space-x-1.5 bg-blue-100 text-blue-800 text-xs font-bold px-3 py-1 rounded-full mb-2">
              <Award className="w-3.5 h-3.5" />
              <span>Phân hệ 9.0: Quản Lý Điểm Học Tập &amp; Đánh Giá</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Không Gian Chấm Bài &amp; Bảng Điểm
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Đánh giá tiêu chí ngữ pháp, từ vựng và độ lưu loát cho học viên kèm cơ chế sửa điểm hàng loạt
            </p>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center p-1 bg-slate-200/80 rounded-2xl shrink-0 self-start sm:self-center">
            <button
              onClick={() => setActiveTab('pending')}
              className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'pending'
                  ? 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock4 className="w-3.5 h-3.5 text-amber-500" />
              <span>Bài chờ chấm ({pendingList.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('graded')}
              className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'graded'
                  ? 'bg-white text-emerald-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>Bảng điểm đã chấm</span>
            </button>

            <button
              onClick={() => setActiveTab('averages')}
              className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'averages'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
              <span>Điểm TB học viên</span>
            </button>
          </div>
        </div>

        {/* TAB 1: BÀI NỘP CHỜ CHẤM (PENDING) */}
        {activeTab === 'pending' && (
          <div className="space-y-4">
            {loadingPending ? (
              <div className="py-20 flex flex-col items-center justify-center space-y-3 bg-white rounded-3xl border border-slate-200">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                <span className="text-xs text-slate-500 font-medium">Đang tải danh sách bài nộp chờ chấm...</span>
              </div>
            ) : pendingList.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3 shadow-xs">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                <h3 className="text-base font-bold text-slate-800">Không có bài nộp nào đang chờ chấm</h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Tuyệt vời! Bạn đã hoàn thành chấm tất cả các bài nộp Writing và Speaking hiện tại của học viên.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pendingList.map((sub) => {
                  const isWriting = sub.submission_type === 'writing';
                  const formattedDate = new Date(sub.submitted_at).toLocaleString('vi-VN', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  });

                  return (
                    <div
                      key={sub.id}
                      className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs hover:shadow-md transition space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span
                            className={`inline-flex items-center space-x-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md ${
                              isWriting
                                ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                : 'bg-purple-100 text-purple-800 border border-purple-200'
                            }`}
                          >
                            {isWriting ? <PenTool className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                            <span>{isWriting ? 'Writing' : 'Speaking'}</span>
                          </span>

                          <span className="text-[11px] text-slate-400 font-medium">{formattedDate}</span>
                        </div>

                        <div>
                          <h3 className="font-bold text-slate-900 text-base line-clamp-1">
                            {sub.exercise_title}
                          </h3>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Học viên: <strong className="text-slate-700">{sub.learner_name}</strong> ({sub.learner_email})
                          </div>
                        </div>

                        {/* Content Preview */}
                        {isWriting ? (
                          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium">
                              <span>Trích đoạn bài viết:</span>
                              <span className="font-bold text-blue-600">{sub.word_count} từ</span>
                            </div>
                            <p className="text-xs text-slate-700 font-serif line-clamp-3 leading-relaxed italic">
                              &ldquo;{sub.writing_content}&rdquo;
                            </p>
                          </div>
                        ) : (
                          <div className="bg-purple-50/70 border border-purple-200 rounded-2xl p-3.5 space-y-2">
                            <div className="flex items-center justify-between text-[11px] text-purple-900 font-bold">
                              <div className="flex items-center space-x-1">
                                <Volume2 className="w-3.5 h-3.5 text-purple-600" />
                                <span>Bản thu âm bài nói</span>
                              </div>
                              <span>{sub.audio_duration_seconds}s</span>
                            </div>
                            <audio controls src={getFullMediaUrl(sub.speaking_audio_url)} className="w-full h-7">
                              Audio
                            </audio>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[11px] text-amber-700 font-medium bg-amber-50 px-2 py-0.5 rounded-md">
                          Chờ chấm điểm
                        </span>

                        <button
                          onClick={() => handleOpenGrading(sub)}
                          className="inline-flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>Chấm điểm ngay</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BẢNG ĐIỂM ĐÃ CHẤM (GRADED + BULK UPDATE) */}
        {activeTab === 'graded' && (
          <div className="space-y-4">
            {/* Filter bar & Bulk edit trigger */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="flex items-center space-x-3 w-full md:w-auto flex-1">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Tìm theo học viên hoặc bài tập..."
                    value={keyword}
                    onChange={(e) => {
                      setKeyword(e.target.value);
                      setPage(1);
                    }}
                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
                  />
                </div>

                <select
                  value={selectedSkill}
                  onChange={(e) => {
                    setSelectedSkill(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:bg-white focus:outline-hidden"
                >
                  <option value="">Tất cả kỹ năng</option>
                  <option value="writing">Writing</option>
                  <option value="speaking">Speaking</option>
                </select>
              </div>

              {/* Action Buttons for Bulk Edit */}
              <div className="flex items-center space-x-2 shrink-0">
                {!isBulkEditMode ? (
                  <button
                    onClick={() => setIsBulkEditMode(true)}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Sửa điểm hàng loạt</span>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => setIsBulkEditMode(false)}
                      className="px-3.5 py-2 border border-slate-200 text-slate-600 font-semibold text-xs rounded-xl hover:bg-slate-50 cursor-pointer"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      onClick={handleSaveBulkUpdate}
                      disabled={savingBulk}
                      className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                    >
                      {savingBulk ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>Lưu thay đổi hàng loạt</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Bảng Dữ Liệu Điểm */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              {loadingGraded ? (
                <div className="py-20 flex flex-col items-center justify-center space-y-3">
                  <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                  <span className="text-xs text-slate-500 font-medium">Đang tải bảng điểm...</span>
                </div>
              ) : gradedList.length === 0 ? (
                <div className="p-12 text-center space-y-3">
                  <Award className="w-10 h-10 text-slate-300 mx-auto" />
                  <h3 className="text-base font-bold text-slate-700">Chưa có bài nộp nào được chấm điểm</h3>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                        <th className="p-3">Học viên</th>
                        <th className="p-3">Bài tập</th>
                        <th className="p-3 w-24">Grammar</th>
                        <th className="p-3 w-24">Vocab</th>
                        <th className="p-3 w-24">Fluency</th>
                        <th className="p-3 w-28 text-center">Tổng điểm</th>
                        <th className="p-3">Nhận xét của Giảng viên</th>
                        <th className="p-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {gradedList.map((g) => {
                        const rowData = bulkEditRows[g.id] || {
                          grammar_score: g.grammar_score,
                          vocabulary_score: g.vocabulary_score,
                          fluency_coherence_score: g.fluency_coherence_score,
                          teacher_feedback: g.teacher_feedback || ''
                        };

                        const currentTotal = isBulkEditMode
                          ? previewTotal(rowData.grammar_score, rowData.vocabulary_score, rowData.fluency_coherence_score)
                          : g.total_score;

                        return (
                          <tr key={g.id} className="hover:bg-slate-50/80 transition">
                            <td className="p-3">
                              <div className="font-bold text-slate-900">{g.learner_name}</div>
                              <div className="text-[11px] text-slate-400">{g.learner_email}</div>
                            </td>

                            <td className="p-3 max-w-[180px]">
                              <div className="font-semibold text-slate-800 truncate">{g.exercise_title}</div>
                              <span className="text-[10px] text-slate-400 uppercase font-bold">{g.submission_type}</span>
                            </td>

                            {/* Grammar Score */}
                            <td className="p-3">
                              {isBulkEditMode ? (
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  value={rowData.grammar_score}
                                  onChange={(e) =>
                                    setBulkEditRows({
                                      ...bulkEditRows,
                                      [g.id]: { ...rowData, grammar_score: e.target.value }
                                    })
                                  }
                                  className="w-16 p-1 border border-slate-300 rounded-lg text-center font-bold focus:ring-2 focus:ring-blue-500"
                                />
                              ) : (
                                <span className="font-bold text-slate-700">{g.grammar_score}</span>
                              )}
                            </td>

                            {/* Vocabulary Score */}
                            <td className="p-3">
                              {isBulkEditMode ? (
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  value={rowData.vocabulary_score}
                                  onChange={(e) =>
                                    setBulkEditRows({
                                      ...bulkEditRows,
                                      [g.id]: { ...rowData, vocabulary_score: e.target.value }
                                    })
                                  }
                                  className="w-16 p-1 border border-slate-300 rounded-lg text-center font-bold focus:ring-2 focus:ring-blue-500"
                                />
                              ) : (
                                <span className="font-bold text-slate-700">{g.vocabulary_score}</span>
                              )}
                            </td>

                            {/* Fluency Score */}
                            <td className="p-3">
                              {isBulkEditMode ? (
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  value={rowData.fluency_coherence_score}
                                  onChange={(e) =>
                                    setBulkEditRows({
                                      ...bulkEditRows,
                                      [g.id]: { ...rowData, fluency_coherence_score: e.target.value }
                                    })
                                  }
                                  className="w-16 p-1 border border-slate-300 rounded-lg text-center font-bold focus:ring-2 focus:ring-blue-500"
                                />
                              ) : (
                                <span className="font-bold text-slate-700">{g.fluency_coherence_score}</span>
                              )}
                            </td>

                            {/* Total Score */}
                            <td className="p-3 text-center">
                              <span className="inline-block px-2.5 py-1 rounded-xl bg-blue-50 text-blue-700 font-extrabold text-sm border border-blue-200">
                                {currentTotal} đ
                              </span>
                            </td>

                            {/* Teacher Feedback */}
                            <td className="p-3 max-w-xs">
                              {isBulkEditMode ? (
                                <input
                                  type="text"
                                  value={rowData.teacher_feedback}
                                  onChange={(e) =>
                                    setBulkEditRows({
                                      ...bulkEditRows,
                                      [g.id]: { ...rowData, teacher_feedback: e.target.value }
                                    })
                                  }
                                  className="w-full p-1 border border-slate-300 rounded-lg text-xs"
                                />
                              ) : (
                                <p className="text-slate-600 line-clamp-1 italic text-[11px]">
                                  {g.teacher_feedback || '—'}
                                </p>
                              )}
                            </td>

                            {/* Thao tác */}
                            <td className="p-3 text-right space-x-1 whitespace-nowrap">
                              {!isBulkEditMode && (
                                <>
                                  <button
                                    onClick={() => handleOpenEditGrade(g)}
                                    title="Sửa điểm bài này"
                                    className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteGrade(g.id)}
                                    title="Xóa điểm"
                                    className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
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

              {/* Phân trang */}
              {totalPages > 1 && (
                <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                  <span>Tổng cộng <strong>{totalCount}</strong> bài đã chấm</span>
                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="p-1.5 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span>Trang {page} / {totalPages}</span>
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
          </div>
        )}

        {/* TAB 3: ĐIỂM TRUNG BÌNH HỌC VIÊN (AVERAGES) */}
        {activeTab === 'averages' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center max-w-sm">
              <Search className="w-4 h-4 text-slate-400 mr-2" />
              <input
                type="text"
                placeholder="Tìm học viên theo tên hoặc email..."
                value={averagesKeyword}
                onChange={(e) => setAveragesKeyword(e.target.value)}
                className="w-full text-xs bg-transparent focus:outline-hidden"
              />
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              {loadingAverages ? (
                <div className="py-20 flex flex-col items-center justify-center space-y-3">
                  <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                  <span className="text-xs text-slate-500 font-medium">Đang tính toán điểm trung bình...</span>
                </div>
              ) : averagesList.length === 0 ? (
                <div className="p-12 text-center text-slate-400">Không có dữ liệu học viên</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                        <th className="p-3">Học viên</th>
                        <th className="p-3">ĐTB Writing</th>
                        <th className="p-3">ĐTB Speaking</th>
                        <th className="p-3 font-bold text-blue-700">ĐTB Chung (Overall)</th>
                        <th className="p-3">Số bài đã chấm</th>
                        <th className="p-3">Chờ chấm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {averagesList.map((item) => (
                        <tr key={item.user_id} className="hover:bg-slate-50/80 transition">
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{item.username}</div>
                            <div className="text-[11px] text-slate-400">{item.email}</div>
                          </td>
                          <td className="p-3 font-semibold text-slate-700">{item.avg_writing} đ</td>
                          <td className="p-3 font-semibold text-slate-700">{item.avg_speaking} đ</td>
                          <td className="p-3">
                            <span className="px-2.5 py-1 rounded-xl bg-blue-100 text-blue-800 font-black text-sm">
                              {item.avg_overall} đ
                            </span>
                          </td>
                          <td className="p-3 font-semibold text-emerald-700">{item.total_graded} bài</td>
                          <td className="p-3 font-semibold text-amber-700">{item.total_pending} bài</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* MODAL CHẤM ĐIỂM (WBS 9.4) */}
      {gradingSubmission && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-xl space-y-5 animate-scale-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <Award className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-base">
                  Chấm điểm bài nộp #{gradingSubmission.id}
                </h3>
              </div>
              <button
                onClick={() => setGradingSubmission(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Nội dung bài nộp xem trước */}
            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1">
                <div className="font-bold text-slate-900 text-sm">{gradingSubmission.exercise_title}</div>
                <div className="text-slate-500">Học viên: {gradingSubmission.learner_name} ({gradingSubmission.learner_email})</div>
              </div>

              {gradingSubmission.submission_type === 'writing' ? (
                <div className="space-y-1">
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>Nội dung bài viết:</span>
                    <span className="text-blue-600 font-mono">{gradingSubmission.word_count} từ</span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 font-serif text-slate-800 leading-relaxed whitespace-pre-line max-h-48 overflow-y-auto">
                    {gradingSubmission.writing_content}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <span className="font-bold text-slate-700">File thu âm Speaking:</span>
                  <audio controls src={getFullMediaUrl(gradingSubmission.speaking_audio_url)} className="w-full">
                    Audio preview
                  </audio>
                </div>
              )}
            </div>

            {/* Form chấm điểm 3 tiêu chí */}
            <form onSubmit={handleSaveGrading} className="space-y-4 text-xs pt-2 border-t border-slate-100">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Ngữ pháp (Grammar) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={grammarScore}
                    onChange={(e) => setGrammarScore(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold text-center text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Từ vựng (Vocabulary) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={vocabScore}
                    onChange={(e) => setVocabScore(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold text-center text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Lưu loát (Fluency) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={fluencyScore}
                    onChange={(e) => setFluencyScore(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl font-bold text-center text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Tổng điểm tự động */}
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 flex items-center justify-between">
                <span className="font-bold text-blue-900">Điểm tổng kết tự động (Total Score):</span>
                <span className="text-xl font-black text-blue-700">
                  {previewTotal(grammarScore, vocabScore, fluencyScore)} / 100 đ
                </span>
              </div>

              {/* Lời nhận xét */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nhận xét &amp; Góp ý sửa bài của Giảng viên
                </label>
                <textarea
                  rows="3"
                  placeholder="Góp ý chi tiết về cách dùng từ, các lỗi ngữ pháp hoặc lưu ý phát âm..."
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  className="w-full p-3 border border-slate-200 rounded-xl leading-relaxed text-slate-800 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setGradingSubmission(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingGrade}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center space-x-1.5"
                >
                  {submittingGrade && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Lưu điểm &amp; Đánh giá</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL SỬA ĐIỂM ĐƠN LẺ (WBS 9.5) */}
      {editingGrade && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4 animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">Chỉnh sửa điểm #{editingGrade.id}</h3>
              <button
                onClick={() => setEditingGrade(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSingleEdit} className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Grammar</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={editGrammar}
                    onChange={(e) => setEditGrammar(e.target.value)}
                    className="w-full p-2 border border-slate-200 rounded-xl text-center font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Vocab</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={editVocab}
                    onChange={(e) => setEditVocab(e.target.value)}
                    className="w-full p-2 border border-slate-200 rounded-xl text-center font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fluency</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    required
                    value={editFluency}
                    onChange={(e) => setEditFluency(e.target.value)}
                    className="w-full p-2 border border-slate-200 rounded-xl text-center font-bold"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex justify-between items-center">
                <span className="font-bold text-slate-700">Điểm tổng kết mới:</span>
                <span className="text-base font-black text-blue-600">
                  {previewTotal(editGrammar, editVocab, editFluency)} đ
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nhận xét sửa bài</label>
                <textarea
                  rows="3"
                  value={editFeedback}
                  onChange={(e) => setEditFeedback(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 rounded-xl leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingGrade(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingSingleEdit}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center space-x-1.5"
                >
                  {savingSingleEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Lưu thay đổi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default GradingWorkspacePage;
