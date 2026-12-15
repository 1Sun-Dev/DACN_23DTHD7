import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Clock, ChevronLeft, ChevronRight, Flag, Send, Loader2, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import examService from '../services/examService';
import { AudioBlock, ImageGallery, PassageHtml } from '../components/exam/ExamMedia';
import {
  buildQuestionBlocks,
  partLabel,
  partNumber,
  optionKey,
  displayNumber,
  isListeningOnlyOption,
  isTwoColumnBlock
} from '../utils/examDisplay';

const formatTime = (seconds) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mmss = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return h > 0 ? `${h}:${mmss}` : mmss;
};

/** Một câu trong phòng thi: audio/ảnh riêng (Part 1, 2), đề, phương án */
const RoomQuestion = ({ question, index, selected, flagged, onSelect, onToggleFlag }) => {
  const options = question.options || [];
  const lettersOnly = options.length > 0 && options.every(isListeningOnlyOption);

  return (
    <div id={`room-q-${question.id}`} className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="shrink-0 w-9 h-9 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
            {displayNumber(question, index)}
          </span>
          {question.question_text && (
            <div className="pt-1.5 text-slate-900 font-semibold text-sm sm:text-base leading-relaxed whitespace-pre-line">
              {question.question_text}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onToggleFlag(question.id)}
          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
            flagged ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
          aria-pressed={flagged}
        >
          <Flag className={`w-3.5 h-3.5 ${flagged ? 'fill-amber-500 text-amber-500' : ''}`} />
          <span className="hidden sm:inline">{flagged ? 'Đã gắn cờ' : 'Gắn cờ'}</span>
        </button>
      </div>

      <AudioBlock key={question.audio_url} src={question.audio_url} />
      {question.image_url && <ImageGallery urls={[question.image_url]} />}

      {options.length === 0 ? (
        <div className="text-xs text-slate-400 italic">Không có danh sách đáp án.</div>
      ) : (
        <div className={lettersOnly ? 'flex flex-wrap gap-2 pl-11' : 'space-y-2 sm:pl-11'}>
          {options.map((opt) => {
            const key = optionKey(opt);
            const isSelected = selected === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelect(question.id, key)}
                aria-pressed={isSelected}
                className={`text-left rounded-2xl border transition flex items-center gap-3 cursor-pointer ${
                  lettersOnly ? 'px-4 py-2.5' : 'w-full p-3.5'
                } ${isSelected ? 'bg-blue-50/80 border-blue-500 ring-2 ring-blue-500/30' : 'bg-white border-slate-200 hover:bg-slate-50'}`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition ${
                    isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 border border-slate-300'
                  }`}
                >
                  {key}
                </span>
                {!isListeningOnlyOption(opt) && (
                  <span className={`text-sm ${isSelected ? 'font-semibold text-blue-900' : 'text-slate-700'}`}>{opt.option_text}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const ExamRoomPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [examTitle, setExamTitle] = useState('');
  const [attemptId, setAttemptId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [blockIndex, setBlockIndex] = useState(0);

  // { [questionId]: 'A' | 'B' | 'C' | 'D' }
  const [answers, setAnswers] = useState({});
  const [flagged, setFlagged] = useState({});

  const [timeLeft, setTimeLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Ref giữ giá trị mới nhất để tự nộp khi hết giờ không bị stale closure
  const answersRef = useRef({});
  const attemptIdRef = useRef(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    attemptIdRef.current = attemptId;
  }, [attemptId]);

  const blocks = useMemo(() => buildQuestionBlocks(questions), [questions]);
  // Vị trí câu (theo thứ tự trong đề) -> khối chứa câu đó
  const blockOfIndex = useMemo(() => {
    const map = {};
    blocks.forEach((b, bi) => b.items.forEach(({ index }) => (map[index] = bi)));
    return map;
  }, [blocks]);
  const paletteByPart = useMemo(() => {
    const parts = [];
    questions.forEach((q, index) => {
      const part = partNumber(q.toeic_part);
      let last = parts[parts.length - 1];
      if (!last || last.part !== part) {
        last = { part, items: [] };
        parts.push(last);
      }
      last.items.push({ question: q, index });
    });
    return parts;
  }, [questions]);

  const handleSubmitExam = useCallback(
    async (isTimeout = false) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);

      try {
        const currentAttemptId = attemptIdRef.current;
        // Backend (examService.submitExamAttempt) nhận { questionId, selectedAnswer }
        const formattedAnswers = Object.entries(answersRef.current).map(([qId, val]) => ({
          questionId: Number(qId),
          selectedAnswer: val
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
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [navigate]
  );

  useEffect(() => {
    let isMounted = true;

    const startSession = async () => {
      try {
        const data = await examService.startExam(id);
        if (!isMounted) return;

        setExamTitle(data.examTitle || '');
        setAttemptId(data.attemptId);
        setQuestions(data.questions || []);

        let remainingSeconds = (Number(data.durationMinutes) || 45) * 60;
        if (data.startedAt) {
          const elapsed = Math.floor((Date.now() - new Date(data.startedAt).getTime()) / 1000);
          if (elapsed > 0 && elapsed < remainingSeconds) remainingSeconds -= elapsed;
        }
        setTimeLeft(Math.max(1, remainingSeconds));
        setLoading(false);
      } catch (err) {
        console.error('Không thể bắt đầu bài thi:', err);
        toast.error(err.message || 'Lỗi khi bắt đầu bài thi');
        if (isMounted) navigate('/exams', { replace: true });
      }
    };

    startSession();
    return () => {
      isMounted = false;
    };
  }, [id, navigate]);

  // Đồng hồ đếm ngược
  useEffect(() => {
    if (loading || submitting) return undefined;
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [loading, submitting]);

  useEffect(() => {
    if (!loading && timeLeft === 0 && attemptIdRef.current) {
      handleSubmitExam(true);
    }
  }, [loading, timeLeft, handleSubmitExam]);

  const goToBlock = (bi) => {
    setBlockIndex(Math.max(0, Math.min(blocks.length - 1, bi)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectOption = (questionId, key) => setAnswers((prev) => ({ ...prev, [questionId]: key }));
  const handleToggleFlag = (questionId) => setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] }));

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center space-y-4">
        <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
        <div className="text-sm font-semibold text-slate-700">Đang khởi tạo phòng thi và tải bộ câu hỏi...</div>
      </div>
    );
  }

  const block = blocks[blockIndex];
  const answeredCount = Object.keys(answers).length;
  const totalCount = questions.length;
  const flaggedCount = Object.values(flagged).filter(Boolean).length;
  const isTimeUrgent = timeLeft < 300;
  const twoCol = isTwoColumnBlock(block);
  const firstItem = block?.items[0];
  const lastItem = block?.items[block.items.length - 1];

  const questionList = block ? (
    <div className="space-y-8">
      {block.items.map(({ question, index }) => (
        <RoomQuestion
          key={question.id}
          question={question}
          index={index}
          selected={answers[question.id]}
          flagged={!!flagged[question.id]}
          onSelect={handleSelectOption}
          onToggleFlag={handleToggleFlag}
        />
      ))}
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="bg-blue-600 text-white font-bold text-xs px-2.5 py-1 rounded-lg shrink-0">Phòng thi</div>
            <h1 className="font-bold text-slate-900 text-sm sm:text-base truncate">{examTitle}</h1>
          </div>

          <div className="flex items-center space-x-3 sm:space-x-4">
            <div
              className={`flex items-center space-x-2 px-3.5 py-1.5 rounded-xl border font-mono font-bold text-sm sm:text-base transition ${
                isTimeUrgent ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse' : 'bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              <Clock className={`w-4 h-4 ${isTimeUrgent ? 'text-rose-600' : 'text-blue-600'}`} />
              <span>{formatTime(timeLeft)}</span>
            </div>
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

      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-xs flex flex-col min-w-0">
          {block ? (
            <div className="space-y-5 flex-1">
              <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-slate-100">
                <span className="bg-blue-100 text-blue-800 text-xs font-bold px-3 py-1 rounded-full">
                  {block.items.length > 1
                    ? `Câu ${displayNumber(firstItem.question, firstItem.index)}–${displayNumber(lastItem.question, lastItem.index)}`
                    : `Câu ${displayNumber(firstItem.question, firstItem.index)}`}
                </span>
                <span className="text-xs font-medium text-slate-500">{partLabel(block.part)}</span>
              </div>

              {block.group?.audio_url && <AudioBlock key={block.group.audio_url} src={block.group.audio_url} />}

              {twoCol ? (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 xl:sticky xl:top-24 xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto">
                    <ImageGallery urls={block.group.image_urls} />
                    <PassageHtml html={block.group.passage_html} />
                  </div>
                  {questionList}
                </div>
              ) : (
                questionList
              )}
            </div>
          ) : (
            <div className="py-20 text-center text-slate-400">Không có dữ liệu câu hỏi.</div>
          )}

          <div className="flex items-center justify-between pt-6 mt-6 border-t border-slate-100">
            <button
              onClick={() => goToBlock(blockIndex - 1)}
              disabled={blockIndex === 0}
              className="inline-flex items-center space-x-1.5 px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Trước</span>
            </button>
            <span className="text-xs text-slate-500 font-medium">
              {blockIndex + 1} / {blocks.length}
            </span>
            <button
              onClick={() => goToBlock(blockIndex + 1)}
              disabled={blockIndex >= blocks.length - 1}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition shadow-xs"
            >
              <span>Tiếp</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
                <span>Tiến độ</span>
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
                <span>Gắn cờ ({flaggedCount})</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-3 h-3 rounded-full border-2 border-blue-500" />
                <span>Đang xem</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 max-h-[50vh] overflow-y-auto pr-1 space-y-3">
              {paletteByPart.map(({ part, items }) => (
                <div key={`${part}-${items[0].index}`}>
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    {part ? `Part ${part}` : 'Câu hỏi'}
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {items.map(({ question: q, index }) => {
                      const isCurrent = blockOfIndex[index] === blockIndex;
                      let style = answers[q.id] ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200';
                      if (isCurrent) style += ' ring-2 ring-blue-500 ring-offset-1';
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => goToBlock(blockOfIndex[index])}
                          className={`relative h-8 rounded-lg text-[11px] font-semibold flex items-center justify-center transition cursor-pointer ${style}`}
                        >
                          {displayNumber(q, index)}
                          {flagged[q.id] && (
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full border border-white" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={() => setShowSubmitModal(true)}
              disabled={submitting}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center space-x-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Nộp bài thi</span>
            </button>
          </div>
        </aside>
      </main>

      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-slate-900 text-base">Xác nhận nộp bài</h3>
              </div>
              <button onClick={() => setShowSubmitModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer" aria-label="Đóng">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <p>Sau khi nộp, hệ thống tự chấm điểm và hiển thị kết quả chi tiết.</p>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-1.5 font-medium">
                <div className="flex justify-between">
                  <span>Số câu đã làm:</span>
                  <span className="font-bold text-blue-600">{answeredCount} câu</span>
                </div>
                <div className="flex justify-between">
                  <span>Số câu chưa làm:</span>
                  <span className="font-bold text-rose-600">{totalCount - answeredCount} câu</span>
                </div>
                {flaggedCount > 0 && (
                  <div className="flex justify-between">
                    <span>Câu đang gắn cờ:</span>
                    <span className="font-bold text-amber-600">{flaggedCount} câu</span>
                  </div>
                )}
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
