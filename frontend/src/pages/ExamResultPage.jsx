import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  BookOpen,
  ArrowRight,
  RotateCcw,
  Volume2,
  Lightbulb,
  Sparkles,
  ChevronLeft,
  Loader2
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import examService from '../services/examService';
import { getFullMediaUrl } from '../utils/audioUtils';

const CEFR_DESCRIPTIONS = {
  A1: 'Mất gốc / Sơ cấp - Cần tập trung củng cố phát âm, ngữ pháp căn bản và vốn từ vựng cơ bản.',
  A2: 'Sơ trung cấp - Đã nắm được các mẫu câu giao tiếp cơ bản, cần mở rộng vốn từ và luyện nghe câu đơn giản.',
  B1: 'Trung cấp - Có khả năng hiểu các ý chính của bài nói và viết chuẩn mực, sẵn sàng luyện thi TOEIC 450 - 600.',
  B2: 'Trung cao cấp - Giao tiếp trôi chảy với người bản ngữ, hiểu các bài phát biểu phức tạp, tương đương TOEIC 650 - 785.',
  C1: 'Cao cấp - Sử dụng ngôn ngữ linh hoạt, chuyên sâu trong học thuật và môi trường làm việc quốc tế (TOEIC 800 - 900).',
  C2: 'Thành thạo - Năng lực sử dụng tiếng Anh gần như người bản xứ (TOEIC 905 - 990).'
};

const ExamResultPage = () => {
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [filterMode, setFilterMode] = useState('all'); // 'all', 'correct', 'incorrect'

  useEffect(() => {
    let isMounted = true;

    const loadReview = async () => {
      setLoading(true);
      try {
        const res = await examService.getAttemptReview(attemptId);
        if (isMounted) {
          setData(res.data || res);
        }
      } catch (err) {
        console.error('Lỗi khi tải kết quả bài thi:', err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadReview();

    return () => {
      isMounted = false;
    };
  }, [attemptId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center space-y-3">
          <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
          <span className="text-sm font-medium text-slate-500">Đang phân tích kết quả bài thi...</span>
        </div>
      </div>
    );
  }

  if (!data || !data.attempt) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center space-y-4 p-6">
          <HelpCircle className="w-12 h-12 text-slate-300" />
          <h2 className="text-lg font-bold text-slate-800">Không tìm thấy kết quả lượt thi này</h2>
          <button
            onClick={() => navigate('/exams')}
            className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold cursor-pointer"
          >
            Quay lại danh sách đề thi
          </button>
        </div>
      </div>
    );
  }

  const { attempt, answers = [], placement_level, recommended_courses = [] } = data;
  const isPlacement = attempt.exam_type === 'placement_test';

  // Lọc câu hỏi theo tab
  const filteredAnswers = answers.filter((item) => {
    if (filterMode === 'correct') return item.is_correct;
    if (filterMode === 'incorrect') return !item.is_correct;
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        {/* Back Link */}
        <div>
          <Link
            to="/exams"
            className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Danh sách đề thi</span>
          </Link>
        </div>

        {/* Scorecard Hero Banner */}
        <div className="bg-gradient-to-br from-blue-700 via-indigo-700 to-indigo-900 rounded-3xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div className="space-y-3 max-w-xl">
              <div className="inline-flex items-center space-x-2 bg-white/20 px-3 py-1 rounded-full text-xs font-medium backdrop-blur-xs">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Kết Quả Đánh Giá Năng Lực</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {attempt.exam_title}
              </h1>
              <p className="text-blue-100 text-xs sm:text-sm leading-relaxed">
                {attempt.feedback || 'Bạn đã hoàn thành bài kiểm tra trực tuyến thành công.'}
              </p>

              {/* CEFR Level Box (if placement test) */}
              {isPlacement && placement_level && (
                <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-4 mt-2 space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs uppercase tracking-wider text-blue-200 font-bold">
                      Trình độ tương đương CEFR:
                    </span>
                    <span className="px-2.5 py-0.5 bg-amber-400 text-slate-900 font-black text-sm rounded-lg shadow-xs">
                      {placement_level}
                    </span>
                  </div>
                  <p className="text-xs text-blue-100">
                    {CEFR_DESCRIPTIONS[placement_level] || 'Năng lực tiếng Anh được đánh giá theo khung chuẩn châu Âu.'}
                  </p>
                </div>
              )}
            </div>

            {/* Score Display Card */}
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 sm:p-7 text-center flex flex-col items-center justify-center shrink-0 min-w-[200px] space-y-2">
              <span className="text-xs uppercase tracking-wider text-blue-200 font-bold">
                Điểm số đạt được
              </span>
              <div className="text-4xl sm:text-5xl font-black tracking-tight text-white">
                {attempt.score}
              </div>
              <div className="flex items-center space-x-2 text-xs text-blue-100 pt-1 font-medium">
                <span>{attempt.correct_count} / {attempt.total_questions} câu đúng</span>
                <span>&bull;</span>
                <span>{attempt.percentage}%</span>
              </div>
              {attempt.status === 'timeout' && (
                <span className="text-[11px] bg-rose-500/80 text-white font-bold px-2 py-0.5 rounded-full mt-1">
                  Thu bài do hết giờ
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Khóa Học Đề Xuất (Cho bài kiểm tra đầu vào) */}
        {isPlacement && recommended_courses.length > 0 && (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-xs space-y-5">
            <div className="flex items-center space-x-2 text-slate-900">
              <BookOpen className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-bold">Khóa Học Đề Xuất Cho Trình Độ Của Bạn</h2>
            </div>
            <p className="text-xs text-slate-500">
              Dựa vào kết quả kiểm tra năng lực, đây là các khóa học được thiết kế phù hợp nhất giúp bạn bứt phá:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {recommended_courses.map((course) => {
                const thumb = course.thumbnail_url ? getFullMediaUrl(course.thumbnail_url) : null;

                return (
                  <div
                    key={course.id}
                    className="border border-slate-200 rounded-2xl p-4 flex flex-col justify-between hover:border-blue-300 hover:shadow-xs transition group"
                  >
                    <div className="space-y-3">
                      <div className="h-32 bg-slate-100 rounded-xl overflow-hidden flex items-center justify-center relative">
                        {thumb ? (
                          <img src={thumb} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-sm">
                            {course.level} Course
                          </div>
                        )}
                        <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 bg-blue-600 text-white rounded-md">
                          {course.level}
                        </span>
                      </div>

                      <h3 className="font-bold text-slate-900 text-sm group-hover:text-blue-600 transition line-clamp-1">
                        {course.title}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-2">
                        {course.description || 'Khóa học giúp củng cố toàn diện kiến thức theo cấp độ.'}
                      </p>
                    </div>

                    <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">
                        {course.total_lessons || 0} bài giảng
                      </span>
                      <Link
                        to={`/courses/${course.id}`}
                        className="inline-flex items-center space-x-1 text-xs font-bold text-blue-600 hover:text-blue-700"
                      >
                        <span>Khám phá ngay</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Xem Lại Chi Tiết Đáp Án & Lời Giải Thích */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
                <Lightbulb className="w-5 h-5 text-amber-500" />
                <span>Chi Tiết Đáp Án & Lời Giải Thích</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Xem lại các câu trả lời của bạn, đối chiếu với đáp án chính xác và đọc giải thích ngữ pháp
              </p>
            </div>

            {/* Bộ lọc câu đúng / sai */}
            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              <button
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tất cả ({answers.length})
              </button>
              <button
                onClick={() => setFilterMode('correct')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  filterMode === 'correct'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-emerald-700 hover:text-emerald-800'
                }`}
              >
                Đúng ({attempt.correct_count || 0})
              </button>
              <button
                onClick={() => setFilterMode('incorrect')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  filterMode === 'incorrect'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-rose-700 hover:text-rose-800'
                }`}
              >
                Sai / Bỏ qua ({attempt.incorrect_count || 0})
              </button>
            </div>
          </div>

          {/* Danh sách câu hỏi và giải thích */}
          <div className="space-y-6">
            {filteredAnswers.map((item, idx) => {
              const isCorrect = item.is_correct;
              const hasSelected = !!item.selected_option;

              return (
                <div
                  key={item.id || idx}
                  className={`border rounded-2xl p-5 space-y-4 transition ${
                    isCorrect
                      ? 'border-emerald-200 bg-emerald-50/20'
                      : 'border-rose-200 bg-rose-50/20'
                  }`}
                >
                  {/* Question Header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-xs bg-slate-100 px-2.5 py-1 rounded-md text-slate-800">
                        Câu {idx + 1}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        TOEIC Part {item.toeic_part}
                      </span>
                    </div>

                    <div className="flex items-center space-x-1.5">
                      {isCorrect ? (
                        <span className="inline-flex items-center space-x-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Chính xác (+{item.points || 1} đ)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 text-xs font-bold text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Chưa chính xác (0 đ)</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Passage nếu có */}
                  {item.passage_text && (
                    <div className="bg-white border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 font-serif leading-relaxed whitespace-pre-line">
                      {item.passage_text}
                    </div>
                  )}

                  {/* Audio nếu có */}
                  {item.audio_url && (
                    <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-2.5 flex items-center space-x-2">
                      <Volume2 className="w-4 h-4 text-blue-600" />
                      <audio controls src={getFullMediaUrl(item.audio_url)} className="w-full h-7">
                        Trình duyệt không hỗ trợ audio
                      </audio>
                    </div>
                  )}

                  {/* Question Text */}
                  <div className="font-bold text-slate-900 text-sm leading-relaxed">
                    {item.question_text}
                  </div>

                  {/* Danh sách 4 Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {item.options &&
                      item.options.map((opt) => {
                        const isCorrectOption = opt.option_key === item.correct_answer;
                        const isUserChoice = opt.option_key === item.selected_option;

                        let cardStyle = 'border-slate-200 bg-white text-slate-700';
                        if (isCorrectOption) {
                          cardStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold';
                        } else if (isUserChoice && !isCorrect) {
                          cardStyle = 'border-rose-400 bg-rose-50 text-rose-900 line-through';
                        }

                        return (
                          <div
                            key={opt.id || opt.option_key}
                            className={`p-3 rounded-xl border flex items-center justify-between text-xs transition ${cardStyle}`}
                          >
                            <div className="flex items-center space-x-2.5">
                              <span
                                className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] ${
                                  isCorrectOption
                                    ? 'bg-emerald-600 text-white'
                                    : isUserChoice
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {opt.option_key}
                              </span>
                              <span>{opt.option_text}</span>
                            </div>

                            <div>
                              {isCorrectOption && (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                                  Đáp án đúng
                                </span>
                              )}
                              {isUserChoice && !isCorrectOption && (
                                <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-md">
                                  Bạn chọn
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {!hasSelected && (
                    <div className="text-[11px] text-amber-700 font-medium italic">
                      &bull; Bạn chưa chọn câu trả lời cho câu hỏi này trong lúc thi.
                    </div>
                  )}

                  {/* Lời giải thích chi tiết */}
                  {item.explanation_vi && (
                    <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-1 text-xs">
                      <div className="font-bold text-amber-900 flex items-center space-x-1.5">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                        <span>Giải thích chi tiết &amp; Phân tích ngữ pháp:</span>
                      </div>
                      <p className="text-slate-700 leading-relaxed pl-5">
                        {item.explanation_vi}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Action buttons footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-slate-100">
            <Link
              to={`/exams/${attempt.exam_id}/room`}
              className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm lại đề thi này</span>
            </Link>

            <Link
              to="/exams"
              className="inline-flex items-center space-x-1.5 px-4 py-2.5 border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold rounded-xl transition"
            >
              <span>Xem danh sách đề thi khác</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default ExamResultPage;
