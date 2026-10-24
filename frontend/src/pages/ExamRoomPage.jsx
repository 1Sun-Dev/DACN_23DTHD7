import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Flag,
  Send,
  Loader2,
  AlertTriangle,
  Volume2,
  CheckCircle2,
  X
} from 'lucide-react';
import examService from '../services/examService';
import { getFullMediaUrl } from '../utils/audioUtils';

const TOEIC_PART_LABELS = {
  1: 'Part 1: Photographs (Mô tả hình ảnh)',
  2: 'Part 2: Question-Response (Hỏi & Đáp)',
  3: 'Part 3: Short Conversations (Đoạn hội thoại)',
  4: 'Part 4: Short Talks (Bài nói ngắn)',
  5: 'Part 5: Incomplete Sentences (Điền vào câu)',
  6: 'Part 6: Text Completion (Điền vào đoạn văn)',
  7: 'Part 7: Reading Comprehension (Đọc hiểu)'
};

const ExamRoomPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [exam, setExam] = useState(null);
  const [attemptId, setAttemptId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  // Trạng thái đáp án: { [questionId]: 'A' | 'B' | 'C' | 'D' }
  const [answers, setAnswers] = useState({});
  // Trạng thái cờ đánh dấu: { [questionId]: true }
  const [flagged, setFlagged] = useState({});

  // Countdown timer (in seconds)
  const [timeLeft, setTimeLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Ref giữ answers và attemptId mới nhất để auto-submit khi hết giờ không bị stale closure
  const answersRef = useRef({});
  const attemptIdRef = useRef(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    attemptIdRef.current = attemptId;
  }, [attemptId]);

  // Xử lý nộp bài
  const handleSubmitExam = useCallback(async (isTimeout = false) => {
    if (submitting) return;
    setSubmitting(true);

    try {
      const currentAttemptId = attemptIdRef.current;
      const formattedAnswers = Object.entries(answersRef.current).map(([qId, val]) => ({
        question_id: Number(qId),
        selected_option: val
      }));

      if (isTimeout) {
        toast('Hết giờ làm bài! Hệ thống đang tự động thu bài...', { icon: '⏰' });
      }

      await examService.submitExam(currentAttemptId, formattedAnswers);

      toast.success('Đã nộp bài thành công!');
      navigate(`/exams/attempts/${currentAttemptId}/result`, { replace: true });
    } catch (err) {
      console.error('Lỗi khi nộp bài:', err);
      toast.error(err.message || 'Không thể nộp bài thi, vui lòng thử lại');
      setSubmitting(false);
    }
  }, [navigate, submitting]);

  // Khởi động bài thi khi mount
  useEffect(() => {
    let isMounted = true;

    const startSession = async () => {
      try {
        const res = await examService.startExam(id);
        const data = res.data || res;

        if (isMounted) {
          setExam(data.exam);
          setAttemptId(data.attemptId);
          setQuestions(data.questions || []);

          // Tính toán thời gian còn lại
          let remainingSeconds = (data.duration_minutes || 45) * 60;
          if (data.started_at) {
            const elapsed = Math.floor((Date.now() - new Date(data.started_at).getTime()) / 1000);
            if (elapsed > 0 && elapsed < remainingSeconds) {
              remainingSeconds -= elapsed;
            }
          }
          setTimeLeft(Math.max(1, remainingSeconds));
          setLoading(false);
        }
      } catch (err) {
        console.error('Không thể bắt đầu bài thi:', err);
        toast.error(err.message || 'Lỗi khi bắt đầu bài thi');
        if (isMounted) {
          navigate('/exams', { replace: true });
        }
      }
    };

    startSession();

    return () => {
      isMounted = false;
    };
  }, [id, navigate]);

  // Đồng hồ đếm ngược mỗi giây
  useEffect(() => {
    if (loading || timeLeft <= 0 || submitting) return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleSubmitExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [loading, timeLeft, submitting, handleSubmitExam]);

  // Format thời gian hiển thị MM:SS
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Chọn đáp án
  const handleSelectOption = (questionId, optionKey) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: optionKey
    }));
  };

  // Đánh dấu cờ xem lại
  const handleToggleFlag = (questionId) => {
    setFlagged((prev) => ({
      ...prev,
      [questionId]: !prev[questionId]
    }));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center space-y-4">
        <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
        <div className="text-sm font-semibold text-slate-700">
          Đang khởi tạo phòng thi và tải bộ câu hỏi...
        </div>
      </div>
    );
  }

  const currentQ = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const totalCount = questions.length;
  const isTimeUrgent = timeLeft < 300; // Còn dưới 5 phút

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 flex flex-col">
      {/* Top Header Thanh điều khiển bài thi */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-blue-600 text-white font-bold text-xs px-2.5 py-1 rounded-lg">
              Phòng thi trực tuyến
            </div>
            <h1 className="font-bold text-slate-900 text-sm sm:text-base truncate max-w-[200px] sm:max-w-md">
              {exam?.title}
            </h1>
          </div>

          <div className="flex items-center space-x-3 sm:space-x-4">
            {/* Countdown Timer */}
            <div
              className={`flex items-center space-x-2 px-3.5 py-1.5 rounded-xl border font-mono font-bold text-sm sm:text-base transition ${
                isTimeUrgent
                  ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                  : 'bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              <Clock className={`w-4 h-4 ${isTimeUrgent ? 'text-rose-600' : 'text-blue-600'}`} />
              <span>{formatTime(timeLeft)}</span>
            </div>

            {/* Nút nộp bài */}
            <button
              onClick={() => setShowSubmitModal(true)}
              disabled={submitting}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Nộp bài</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Layout */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Cột trái (3 cols): Chi tiết câu hỏi hiện tại */}
        <div className="lg:col-span-3 flex flex-col space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs flex-1 flex flex-col justify-between">
            {currentQ ? (
              <div className="space-y-6">
                {/* Header câu hỏi: Part info, Question Number, Flag button */}
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div className="flex items-center space-x-2">
                    <span className="bg-blue-100 text-blue-800 text-xs font-bold px-3 py-1 rounded-full">
                      Câu {currentIndex + 1} / {totalCount}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {TOEIC_PART_LABELS[currentQ.toeic_part] || `Phần ${currentQ.toeic_part}`}
                    </span>
                  </div>

                  <button
                    onClick={() => handleToggleFlag(currentQ.id)}
                    className={`inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      flagged[currentQ.id]
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Flag className={`w-3.5 h-3.5 ${flagged[currentQ.id] ? 'fill-amber-500 text-amber-500' : ''}`} />
                    <span>{flagged[currentQ.id] ? 'Đã gắn cờ' : 'Gắn cờ xem lại'}</span>
                  </button>
                </div>

                {/* Đoạn văn đọc hiểu nếu có (Part 6, 7) */}
                {currentQ.passage_text && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs sm:text-sm text-slate-700 leading-relaxed font-serif whitespace-pre-line max-h-60 overflow-y-auto">
                    {currentQ.passage_text}
                  </div>
                )}

                {/* File âm thanh nếu có (Part 1 - 4) */}
                {currentQ.audio_url && (
                  <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3 flex items-center space-x-3">
                    <Volume2 className="w-5 h-5 text-blue-600 shrink-0" />
                    <audio
                      controls
                      src={getFullMediaUrl(currentQ.audio_url)}
                      className="w-full h-8"
                    >
                      Trình duyệt không hỗ trợ phát âm thanh.
                    </audio>
                  </div>
                )}

                {/* Nội dung câu hỏi */}
                <div className="text-slate-900 font-semibold text-base sm:text-lg leading-relaxed">
                  {currentQ.question_text}
                </div>

                {/* Danh sách 4 đáp án lựa chọn A, B, C, D */}
                <div className="space-y-3 pt-2">
                  {currentQ.options && currentQ.options.length > 0 ? (
                    currentQ.options.map((opt) => {
                      const isSelected = answers[currentQ.id] === opt.option_key;

                      return (
                        <button
                          key={opt.id || opt.option_key}
                          type="button"
                          onClick={() => handleSelectOption(currentQ.id, opt.option_key)}
                          className={`w-full text-left p-4 rounded-2xl border transition flex items-center space-x-3 cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50/80 border-blue-500 ring-2 ring-blue-500/30'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition ${
                              isSelected
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-700 border border-slate-300'
                            }`}
                          >
                            {opt.option_key}
                          </div>
                          <span
                            className={`text-sm ${
                              isSelected ? 'font-bold text-blue-900' : 'text-slate-700'
                            }`}
                          >
                            {opt.option_text}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <div className="text-xs text-slate-400 italic">Không có danh sách đáp án.</div>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-20 text-center text-slate-400">Không có dữ liệu câu hỏi.</div>
            )}

            {/* Điều hướng Trước / Sau */}
            <div className="flex items-center justify-between pt-6 mt-6 border-t border-slate-100">
              <button
                onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
                disabled={currentIndex === 0}
                className="inline-flex items-center space-x-1.5 px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Câu trước</span>
              </button>

              <span className="text-xs text-slate-500 font-medium">
                {currentIndex + 1} / {totalCount}
              </span>

              <button
                onClick={() => setCurrentIndex((idx) => Math.min(totalCount - 1, idx + 1))}
                disabled={currentIndex === totalCount - 1}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition shadow-xs"
              >
                <span>Câu tiếp theo</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Cột phải (1 col): Palette ma trận câu hỏi & tiến độ */}
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
                <span>Tiến độ làm bài</span>
                <span className="text-blue-600 font-extrabold">
                  {answeredCount} / {totalCount} câu
                </span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${totalCount ? (answeredCount / totalCount) * 100 : 0}%` }}
                />
              </div>
            </div>

            {/* Chú thích màu sắc */}
            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 rounded-full bg-blue-600" />
                <span>Đã làm ({answeredCount})</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 rounded-full bg-slate-100 border border-slate-300" />
                <span>Chưa làm ({totalCount - answeredCount})</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-400" />
                <span>Gắn cờ ({Object.values(flagged).filter(Boolean).length})</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 rounded-full border-2 border-blue-500" />
                <span>Đang xem</span>
              </div>
            </div>

            {/* Bảng nút số câu hỏi (Question Palette) */}
            <div className="pt-2 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-800 mb-3">Danh sách câu hỏi</div>
              <div className="grid grid-cols-5 gap-2 max-h-72 overflow-y-auto pr-1">
                {questions.map((q, idx) => {
                  const isAnswered = !!answers[q.id];
                  const isFlagged = !!flagged[q.id];
                  const isCurrent = idx === currentIndex;

                  let btnStyle = 'bg-slate-100 text-slate-700 hover:bg-slate-200';
                  if (isAnswered) {
                    btnStyle = 'bg-blue-600 text-white font-bold';
                  }
                  if (isCurrent) {
                    btnStyle += ' ring-2 ring-blue-500 ring-offset-2';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`relative h-9 rounded-xl text-xs font-semibold flex items-center justify-center transition cursor-pointer ${btnStyle}`}
                    >
                      <span>{idx + 1}</span>
                      {isFlagged && (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full border border-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nút nộp bài ở sidebar */}
            <div className="pt-2">
              <button
                onClick={() => setShowSubmitModal(true)}
                disabled={submitting}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center space-x-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Nộp bài thi</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL XÁC NHẬN NỘP BÀI */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-slate-900 text-base">Xác nhận nộp bài</h3>
              </div>
              <button
                onClick={() => setShowSubmitModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <p>
                Bạn có chắc chắn muốn nộp bài thi ngay bây giờ không? Sau khi nộp, hệ thống sẽ tự
                động chấm điểm và hiển thị kết quả chi tiết.
              </p>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-1.5 font-medium">
                <div className="flex justify-between">
                  <span>Số câu đã làm:</span>
                  <span className="font-bold text-blue-600">{answeredCount} câu</span>
                </div>
                <div className="flex justify-between">
                  <span>Số câu chưa làm:</span>
                  <span className="font-bold text-rose-600">{totalCount - answeredCount} câu</span>
                </div>
                <div className="flex justify-between">
                  <span>Thời gian còn lại:</span>
                  <span className="font-bold text-slate-800">{formatTime(timeLeft)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50 transition cursor-pointer text-xs"
              >
                Tiếp tục làm bài
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSubmitModal(false);
                  handleSubmitExam(false);
                }}
                disabled={submitting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition cursor-pointer text-xs flex items-center space-x-1.5"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Nộp bài ngay</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamRoomPage;
