import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Sparkles,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Edit3,
  AlertTriangle,
  Loader2,
  Bot,
  ChevronLeft,
  ChevronRight,
  X,
  Save
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import AiTrainingPanel from '../../components/admin/AiTrainingPanel';
import useAuth from '../../hooks/useAuth';
import aiQuestionApi from '../../services/aiQuestionApi';

// Đúng 15 chủ đề model english-qg đã được train (TRAINING_TOPICS ở backend/src/utils/aiTrainingDataset.js)
const PRESET_TOPICS = [
  'Từ loại',
  'Thì động từ',
  'Giới từ',
  'Liên từ',
  'Đại từ',
  'Mệnh đề quan hệ',
  'So sánh',
  'Phân từ',
  'Danh động từ & Động từ nguyên mẫu',
  'Thể bị động',
  'Hòa hợp chủ vị',
  'Câu điều kiện',
  'Động từ khuyết thiếu',
  'Từ hạn định & Lượng từ',
  'Từ vựng thương mại'
];

const CEFR_LEVELS = ['A2', 'B1', 'B2', 'C1'];
const TOEIC_PARTS = ['Part5', 'Part6', 'Part7', 'General'];
const OPTION_KEYS = ['A', 'B', 'C', 'D'];

const STATUS_TABS = [
  { key: 'pending', label: 'Chờ duyệt' },
  { key: 'approved', label: 'Đã duyệt' },
  { key: 'rejected', label: 'Đã từ chối' }
];

const AiQuestionManager = () => {
  const { user } = useAuth();
  // 1. Trạng thái Ollama Health
  const [health, setHealth] = useState(null);
  const [checkingHealth, setCheckingHealth] = useState(true);
  const [healthReloadKey, setHealthReloadKey] = useState(0);

  // 2. Form sinh câu hỏi AI
  const [selectedTopicOption, setSelectedTopicOption] = useState(PRESET_TOPICS[0]);
  const [customTopic, setCustomTopic] = useState('');
  const [cefrLevel, setCefrLevel] = useState('B1');
  const [toeicPart, setToeicPart] = useState('Part5');
  const [count, setCount] = useState(2);
  const [generating, setGenerating] = useState(false);
  const [lastGenSummary, setLastGenSummary] = useState(null);

  // 3. Hàng đợi kiểm duyệt (Review Queue)
  const [activeStatus, setActiveStatus] = useState('pending');
  const [questions, setQuestions] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    totalCount: 0,
    currentPage: 1,
    totalPages: 1
  });
  const [reviewingId, setReviewingId] = useState(null);
  const [listReloadKey, setListReloadKey] = useState(0);

  // 4. Modal Sửa & Duyệt
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [editForm, setEditForm] = useState({
    question_text: '',
    options: { A: '', B: '', C: '', D: '' },
    correct_answer: 'A',
    explanation_vi: ''
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Kiểm tra trạng thái Ollama (chạy lại khi bấm "Kiểm tra lại")
  useEffect(() => {
    let isMounted = true;

    const loadHealth = async () => {
      setCheckingHealth(true);
      try {
        const res = await aiQuestionApi.checkAiHealth();
        if (isMounted) {
          setHealth(res?.data || { online: true, modelLoaded: true, targetModel: 'english-qg' });
        }
      } catch (err) {
        if (isMounted) {
          setHealth(
            err?.data?.data || {
              online: false,
              modelLoaded: false,
              targetModel: 'english-qg',
              error: err?.message || 'Không thể kết nối tới Ollama'
            }
          );
        }
      } finally {
        if (isMounted) setCheckingHealth(false);
      }
    };

    loadHealth();
    return () => {
      isMounted = false;
    };
  }, [healthReloadKey]);

  // Tải hàng đợi kiểm duyệt theo tab/trang (bỏ qua phản hồi cũ khi người dùng đổi tab nhanh)
  useEffect(() => {
    let isMounted = true;

    const loadQuestions = async () => {
      setLoadingList(true);
      try {
        const res = await aiQuestionApi.getAiQuestions({
          status: activeStatus,
          page,
          limit: 10
        });
        if (isMounted) {
          setQuestions(res?.data || []);
          setPagination(
            res?.pagination || {
              totalCount: 0,
              currentPage: page,
              totalPages: 1
            }
          );
        }
      } catch (err) {
        if (isMounted) toast.error(err?.message || 'Không thể tải danh sách câu hỏi AI');
      } finally {
        if (isMounted) setLoadingList(false);
      }
    };

    loadQuestions();
    return () => {
      isMounted = false;
    };
  }, [activeStatus, page, listReloadKey]);

  const checkHealth = () => setHealthReloadKey((k) => k + 1);
  const refreshList = () => setListReloadKey((k) => k + 1);

  const isOllamaReady = Boolean(health?.online && health?.modelLoaded);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!isOllamaReady || generating) return;

    const finalTopic =
      selectedTopicOption === '__custom__' ? customTopic.trim() : selectedTopicOption;

    if (!finalTopic) {
      toast.error('Vui lòng nhập chủ đề câu hỏi');
      return;
    }

    setGenerating(true);
    setLastGenSummary(null);
    try {
      const res = await aiQuestionApi.generateAiQuestions({
        topic: finalTopic,
        cefr_level: cefrLevel,
        toeic_part: toeicPart,
        count: Number(count)
      });

      const data = res?.data || {};
      const elapsedSec = ((data.execution_time_ms || 0) / 1000).toFixed(1);
      const summaryMsg = `Đã sinh thành công ${data.savedCount || 0}/${data.requestedCount || count} câu trong ${elapsedSec}s`;

      setLastGenSummary(summaryMsg);
      toast.success(summaryMsg);

      setActiveStatus('pending');
      setPage(1);
      refreshList();
    } catch (err) {
      toast.error(err?.message || 'Sinh câu hỏi AI thất bại');
    } finally {
      setGenerating(false);
    }
  };

  const handleQuickReview = async (questionId, status) => {
    setReviewingId(questionId);
    try {
      await aiQuestionApi.reviewAiQuestion(questionId, { status });
      toast.success(
        status === 'approved'
          ? `Đã duyệt câu hỏi #${questionId} vào ngân hàng đề`
          : `Đã từ chối câu hỏi #${questionId}`
      );
      refreshList();
    } catch (err) {
      toast.error(err?.message || 'Thao tác kiểm duyệt thất bại');
    } finally {
      setReviewingId(null);
    }
  };

  const openEditModal = (question) => {
    const optsMap = { A: '', B: '', C: '', D: '' };
    (question.options || []).forEach((opt) => {
      if (OPTION_KEYS.includes(opt.option_label)) {
        optsMap[opt.option_label] = opt.option_text;
      }
    });

    setEditingQuestion(question);
    setEditForm({
      question_text: question.question_text || '',
      options: optsMap,
      correct_answer: question.correct_answer || 'A',
      explanation_vi: question.explanation_vi || ''
    });
  };

  const handleSaveAndApprove = async (e) => {
    e.preventDefault();
    if (!editingQuestion) return;

    if (!editForm.question_text.trim()) {
      toast.error('Nội dung câu hỏi không được để trống');
      return;
    }
    if (OPTION_KEYS.some((k) => !editForm.options[k]?.trim())) {
      toast.error('Vui lòng nhập đầy đủ 4 phương án A, B, C, D');
      return;
    }

    setSavingEdit(true);
    try {
      await aiQuestionApi.reviewAiQuestion(editingQuestion.id, {
        status: 'approved',
        question_text: editForm.question_text.trim(),
        options: editForm.options,
        correct_answer: editForm.correct_answer,
        explanation_vi: editForm.explanation_vi.trim()
      });

      toast.success(`Đã cập nhật và duyệt câu hỏi #${editingQuestion.id}`);
      setEditingQuestion(null);
      refreshList();
    } catch (err) {
      toast.error(err?.message || 'Không thể lưu chỉnh sửa câu hỏi');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTabChange = (statusKey) => {
    setActiveStatus(statusKey);
    setPage(1);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* 1. Thanh trạng thái AI (Header Health Bar) */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Quản lý &amp; Kiểm duyệt Câu hỏi AI (Qwen-2.5-3B)
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Sinh câu hỏi TOEIC cục bộ qua Ollama và kiểm duyệt Human-in-the-loop trước khi đưa vào đề thi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {checkingHealth ? (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Đang kiểm tra Ollama...
              </span>
            ) : isOllamaReady ? (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Ollama Online • Model: {health?.targetModel || 'english-qg'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                <AlertTriangle className="w-3.5 h-3.5" />
                Ollama Offline / Chưa nạp model
              </span>
            )}

            <button
              type="button"
              onClick={checkHealth}
              disabled={checkingHealth}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
              Kiểm tra lại
            </button>
          </div>
        </section>

        {/* 2. Form Sinh câu hỏi tự động (AI Generator Panel) */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Sinh câu hỏi tự động bằng AI</h2>
          </div>

          <form onSubmit={handleGenerate} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className={selectedTopicOption === '__custom__' ? 'md:col-span-3' : 'md:col-span-5'}>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Chủ đề (Topic)
              </label>
              <select
                value={selectedTopicOption}
                onChange={(e) => setSelectedTopicOption(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {PRESET_TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                <option value="__custom__">Khác (Tự nhập chủ đề)...</option>
              </select>
            </div>

            {selectedTopicOption === '__custom__' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Chủ đề tùy chỉnh
                </label>
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="VD: Mệnh đề quan hệ"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Trình độ (CEFR)
              </label>
              <select
                value={cefrLevel}
                onChange={(e) => setCefrLevel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Dạng bài TOEIC
              </label>
              <select
                value={toeicPart}
                onChange={(e) => setToeicPart(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {TOEIC_PARTS.map((part) => (
                  <option key={part} value={part}>
                    {part}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Số lượng
              </label>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={!isOllamaReady || generating}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition cursor-pointer disabled:bg-slate-300 disabled:cursor-not-allowed"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang sinh...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Sinh câu hỏi bằng AI
                  </>
                )}
              </button>
            </div>
          </form>

          {generating && (
            <div className="mt-4 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-indigo-50 text-indigo-700 text-sm border border-indigo-100">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>
                Đang gọi mô hình Qwen2.5-3B cục bộ qua Ollama (ước tính 10–30 giây/câu)...
              </span>
            </div>
          )}

          {!generating && lastGenSummary && (
            <div className="mt-4 flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 text-emerald-700 text-sm border border-emerald-100">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{lastGenSummary}</span>
            </div>
          )}
        </section>

        {/* Huấn luyện lại model trên Kaggle (chỉ Admin) */}
        {user?.role === 'Admin' && <AiTrainingPanel />}

        {/* 3. Danh sách Kiểm duyệt Human-in-the-loop (Review Queue) */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4 mb-5">
            <div className="flex flex-wrap items-center gap-2">
              {STATUS_TABS.map((tab) => {
                const isActive = activeStatus === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => handleTabChange(tab.key)}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="text-sm text-slate-500 font-medium">
              Tổng cộng: <span className="text-slate-900 font-bold">{pagination.totalCount}</span> câu hỏi
            </div>
          </div>

          {loadingList ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span className="text-sm">Đang tải danh sách câu hỏi...</span>
            </div>
          ) : questions.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              Không có câu hỏi nào trong mục này.
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q) => (
                <article
                  key={q.id}
                  className="border border-slate-200 rounded-2xl p-5 hover:border-slate-300 transition bg-slate-50/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">#{q.id}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">
                        {q.toeic_part || 'Part5'}
                      </span>
                      {q.cefr_level && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-700">
                          {q.cefr_level}
                        </span>
                      )}
                      {q.topic && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                          {q.topic}
                        </span>
                      )}
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        q.ai_review_status === 'approved'
                          ? 'bg-emerald-100 text-emerald-700'
                          : q.ai_review_status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {q.ai_review_status === 'approved'
                        ? 'Đã duyệt'
                        : q.ai_review_status === 'rejected'
                          ? 'Đã từ chối'
                          : 'Chờ duyệt'}
                    </span>
                  </div>

                  <p className="text-slate-900 font-medium text-base mb-3 leading-relaxed">
                    {q.question_text}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
                    {(q.options || []).map((opt) => {
                      const isCorrect =
                        Boolean(opt.is_correct) || opt.option_label === q.correct_answer;
                      return (
                        <div
                          key={opt.id || opt.option_label}
                          className={`px-3.5 py-2 rounded-xl border text-sm flex items-center gap-2 ${
                            isCorrect
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                              isCorrect
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {opt.option_label}
                          </span>
                          <span>{opt.option_text}</span>
                        </div>
                      );
                    })}
                  </div>

                  {q.explanation_vi && (
                    <div className="bg-blue-50/70 border border-blue-100 rounded-xl px-4 py-2.5 text-sm text-slate-700 mb-3">
                      <span className="font-semibold text-blue-800">Giải thích: </span>
                      {q.explanation_vi}
                    </div>
                  )}

                  {activeStatus === 'pending' && (
                    <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200/80">
                      <button
                        type="button"
                        disabled={reviewingId === q.id}
                        onClick={() => handleQuickReview(q.id, 'rejected')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        Từ chối
                      </button>

                      <button
                        type="button"
                        disabled={reviewingId === q.id}
                        onClick={() => openEditModal(q)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition cursor-pointer disabled:opacity-50"
                      >
                        <Edit3 className="w-4 h-4" />
                        Sửa &amp; Duyệt
                      </button>

                      <button
                        type="button"
                        disabled={reviewingId === q.id}
                        onClick={() => handleQuickReview(q.id, 'approved')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer disabled:opacity-50"
                      >
                        {reviewingId === q.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        Duyệt nhanh
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          {/* Phân trang */}
          {pagination.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Trước
              </button>
              <span className="text-sm text-slate-600 font-medium">
                Trang {pagination.currentPage} / {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Sau
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Modal Sửa & Duyệt */}
      {editingQuestion && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl border border-slate-200 p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                Chỉnh sửa &amp; Duyệt câu hỏi #{editingQuestion.id}
              </h3>
              <button
                type="button"
                onClick={() => setEditingQuestion(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAndApprove} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nội dung câu hỏi
                </label>
                <textarea
                  rows={3}
                  value={editForm.question_text}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, question_text: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {OPTION_KEYS.map((key) => (
                  <div key={key}>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Phương án {key}
                    </label>
                    <input
                      type="text"
                      value={editForm.options[key]}
                      onChange={(e) =>
                        setEditForm((prev) => ({
                          ...prev,
                          options: { ...prev.options, [key]: e.target.value }
                        }))
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Đáp án đúng
                </label>
                <select
                  value={editForm.correct_answer}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, correct_answer: e.target.value }))
                  }
                  className="w-32 px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {OPTION_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {key}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Giải thích (Tiếng Việt)
                </label>
                <textarea
                  rows={3}
                  value={editForm.explanation_vi}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, explanation_vi: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingQuestion(null)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Lưu &amp; Duyệt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AiQuestionManager;
