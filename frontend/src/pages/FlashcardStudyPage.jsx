import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Volume2,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Sparkles,
  Award,
  Loader2
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import vocabService from '../services/vocabService';
import courseService from '../services/courseService';
import {
  playPronunciation,
  prefetchPronunciation,
  getFullMediaUrl,
  PRONUNCIATION_UNAVAILABLE_MESSAGE
} from '../utils/audioUtils';

/** Phát âm, báo lỗi nếu máy không phát được (thay vì im lặng) */
const speak = async (word, audioUrl) => {
  if (!(await playPronunciation(word, audioUrl))) toast.error(PRONUNCIATION_UNAVAILABLE_MESSAGE, { id: 'pronunciation' });
};

const FlashcardStudyPage = () => {
  const [cards, setCards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [loading, setLoading] = useState(true);

  // Bộ lọc
  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [onlyNeedReview, setOnlyNeedReview] = useState(false);

  // Thống kê phiên học
  const [masteredCount, setMasteredCount] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);

  // 1. Tải danh sách khóa học để làm bộ lọc
  useEffect(() => {
    const fetchCourses = async () => {
      try {
        const res = await courseService.getCourses({ limit: 50 });
        setCourses(res.items || res.data || []);
      } catch (err) {
        console.warn('Lỗi tải khóa học:', err.message);
      }
    };
    fetchCourses();
  }, []);

  // 2. Tải danh sách từ vựng theo điều kiện lọc
  useEffect(() => {
    let isMounted = true;

    const loadCards = async () => {
      setLoading(true);
      try {
        const params = {
          limit: 100, // Lấy bộ thẻ tối đa 100 từ
          courseId: selectedCourseId || undefined,
          status: onlyNeedReview ? 'need_review' : undefined
        };

        const res = await vocabService.getVocabularies(params);
        if (isMounted) {
          const items = res.items || [];
          setCards(items);
          setCurrentIndex(0);
          setIsFlipped(false);
          setMasteredCount(0);
          setReviewCount(0);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải flashcards:', err);
          toast.error(err.message || 'Không thể tải danh sách thẻ flashcard');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadCards();

    return () => {
      isMounted = false;
    };
  }, [selectedCourseId, onlyNeedReview]);

  // Điều khiển lật thẻ
  const handleFlip = useCallback(() => {
    setIsFlipped((prev) => !prev);
  }, []);

  // Chuyển thẻ tiếp theo
  const handleNext = useCallback(() => {
    if (currentIndex < cards.length) {
      setIsFlipped(false);
      setCurrentIndex((prev) => prev + 1);
    }
  }, [currentIndex, cards.length]);

  // Quay lại thẻ trước
  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setIsFlipped(false);
      setCurrentIndex((prev) => prev - 1);
    }
  }, [currentIndex]);

  // Xáo trộn bộ thẻ (Shuffle)
  const handleShuffle = () => {
    const shuffled = [...cards].sort(() => Math.random() - 0.5);
    setCards(shuffled);
    setCurrentIndex(0);
    setIsFlipped(false);
    toast.success('Đã xáo trộn thứ tự thẻ ngẫu nhiên! 🔀');
  };

  // Đánh dấu trạng thái và tự động chuyển thẻ
  const handleMarkStatus = async (status) => {
    const currentCard = cards[currentIndex];
    if (!currentCard) return;

    try {
      await vocabService.markStatus(currentCard.id, status);

      if (status === 'mastered') {
        setMasteredCount((c) => c + 1);
        toast.success(`Đã thuộc "${currentCard.word}" 🎉`);
      } else {
        setReviewCount((c) => c + 1);
        toast('Cần ôn tập lại từ này 📝', { icon: '⏰' });
      }

      // Cập nhật trạng thái trong cards
      setCards((prev) =>
        prev.map((c, i) => (i === currentIndex ? { ...c, user_status: status } : c))
      );

      // Chuyển sang thẻ tiếp theo
      handleNext();
    } catch (err) {
      toast.error(err.message || 'Lỗi lưu trạng thái từ vựng');
    }
  };

  // 3. Bắt sự kiện phím tắt bàn phím (Space để lật, Mũi tên Trái/Phải để chuyển)
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Bỏ qua nếu đang gõ trên ô input hoặc select
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleFlip();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleFlip, handleNext, handlePrev]);

  const currentCard = cards[currentIndex];
  const isFinished = cards.length > 0 && currentIndex >= cards.length;

  // Tra trước bản ghi âm của thẻ hiện tại và thẻ kế tiếp để bấm loa là phát ngay
  const nextCard = cards[currentIndex + 1];
  useEffect(() => {
    if (currentCard) prefetchPronunciation(currentCard.word, currentCard.audio_url);
    if (nextCard) prefetchPronunciation(nextCard.word, nextCard.audio_url);
  }, [currentCard, nextCard]);
  const progressPercent = cards.length > 0 ? Math.round(((currentIndex) / cards.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 flex-1 w-full space-y-6 flex flex-col justify-between">
        {/* Top Header & Bộ lọc */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <Link
              to="/vocabularies"
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-white rounded-xl transition cursor-pointer"
              title="Quay lại danh sách từ vựng"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center space-x-2">
                <span>Học Từ Vựng Flashcard 3D</span>
                <Sparkles className="w-5 h-5 text-amber-500" />
              </h1>
              <p className="text-xs text-slate-500">
                Lật thẻ ghi nhớ và ôn luyện phản xạ từ vựng tiếng Anh
              </p>
            </div>
          </div>

          {/* Công cụ & Bộ lọc */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Tất cả chủ đề</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            <button
              onClick={() => setOnlyNeedReview((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                onlyNeedReview
                  ? 'bg-amber-100 border-amber-300 text-amber-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Chỉ từ cần ôn ({onlyNeedReview ? 'Bật' : 'Tắt'})
            </button>

            <button
              onClick={handleShuffle}
              disabled={cards.length < 2}
              title="Xáo trộn thứ tự thẻ"
              className="p-2 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl text-slate-700 transition cursor-pointer disabled:opacity-40"
            >
              <Shuffle className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Thanh Tiến Độ */}
        {cards.length > 0 && !isFinished && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>
                Thẻ {currentIndex + 1} / {cards.length}
              </span>
              <span>{progressPercent}% hoàn thành</span>
            </div>
            <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-blue-600 h-full transition-all duration-300 rounded-full"
                style={{ width: `${((currentIndex + 1) / cards.length) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Nội Dung Chính (Loading / Empty / Completed / Flashcard) */}
        {loading ? (
          <div className="py-28 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
            <span className="text-sm text-slate-500 font-medium">Đang chuẩn bị bộ thẻ học tập...</span>
          </div>
        ) : cards.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4 my-auto">
            <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl mx-auto flex items-center justify-center">
              <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">Không có thẻ từ vựng nào</h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto">
              {onlyNeedReview
                ? 'Tuyệt vời! Bạn không còn từ vựng nào ở trạng thái "Cần ôn tập" trong chủ đề này.'
                : 'Chưa có từ vựng nào được thêm vào chủ đề này. Hãy chọn chủ đề khác.'}
            </p>
            {onlyNeedReview && (
              <button
                onClick={() => setOnlyNeedReview(false)}
                className="px-5 py-2.5 bg-blue-600 text-white font-semibold text-xs rounded-xl shadow-xs hover:bg-blue-700 transition cursor-pointer"
              >
                Học toàn bộ từ vựng
              </button>
            )}
          </div>
        ) : isFinished ? (
          /* Màn hình Chúc Mừng Hoàn Thành Bộ Thẻ */
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-6 my-auto shadow-sm animate-fade-in">
            <div className="w-20 h-20 bg-amber-100 text-amber-600 rounded-3xl mx-auto flex items-center justify-center shadow-inner">
              <Award className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-extrabold text-slate-900">
                Chúc mừng! Bạn đã hoàn thành bộ thẻ 🎉
              </h2>
              <p className="text-sm text-slate-500">
                Bạn đã hoàn thành phiên ôn luyện gồm {cards.length} từ vựng.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 max-w-xs mx-auto">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800">
                <div className="text-2xl font-extrabold">{masteredCount}</div>
                <div className="text-xs font-semibold mt-0.5">Từ đã thuộc</div>
              </div>
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-amber-800">
                <div className="text-2xl font-extrabold">{reviewCount}</div>
                <div className="text-xs font-semibold mt-0.5">Cần ôn lại</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
              <button
                onClick={() => {
                  setCurrentIndex(0);
                  setIsFlipped(false);
                }}
                className="inline-flex items-center space-x-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Học lại từ đầu</span>
              </button>

              <Link
                to="/vocabularies"
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl transition cursor-pointer"
              >
                Về kho từ điển
              </Link>
            </div>
          </div>
        ) : (
          /* THẺ LẬT 3D (FLIP CARD CONTAINER) */
          <div className="space-y-6">
            <div
              className="w-full h-96 sm:h-[420px] cursor-pointer select-none"
              style={{ perspective: '1200px' }}
              onClick={handleFlip}
            >
              <div
                className="relative w-full h-full rounded-3xl transition-transform duration-500 shadow-md"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'
                }}
              >
                {/* MẶT TRƯỚC (Front: Word, IPA, Image, Audio) */}
                <div
                  className="absolute inset-0 bg-white border-2 border-slate-200 rounded-3xl p-8 flex flex-col justify-between items-center text-center"
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden'
                  }}
                >
                  <div className="w-full flex items-center justify-between text-xs text-slate-400">
                    <span className="font-semibold uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-1 rounded-md">
                      Mặt trước &bull; Tiếng Anh
                    </span>
                    <span className="italic">Nhấn [Space] hoặc click để lật</span>
                  </div>

                  <div className="space-y-4 my-auto">
                    {/* Hình ảnh minh họa nếu có */}
                    {currentCard.image_url && (
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-slate-100 mx-auto border border-slate-200 shadow-xs">
                        <img
                          src={getFullMediaUrl(currentCard.image_url)}
                          alt={currentCard.word}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="flex items-center justify-center space-x-2">
                        <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                          {currentCard.word}
                        </h2>
                        {currentCard.part_of_speech && (
                          <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold italic border border-slate-200">
                            {currentCard.part_of_speech}
                          </span>
                        )}
                      </div>

                      {currentCard.ipa && (
                        <p className="text-base font-mono text-blue-600 font-medium">
                          {currentCard.ipa}
                        </p>
                      )}
                    </div>

                    {/* Nút loa phát âm thanh */}
                    <div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          speak(currentCard.word, currentCard.audio_url);
                        }}
                        className="inline-flex items-center space-x-2 px-4 py-2 bg-blue-50 hover:bg-blue-600 text-blue-600 hover:text-white rounded-full font-bold text-xs transition active:scale-95 shadow-xs cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>Nghe phát âm chuẩn</span>
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-400">
                    {currentCard.course_title || 'Chủ đề tổng hợp'}
                  </div>
                </div>

                {/* MẶT SAU (Back: Meaning, Examples) */}
                <div
                  className="absolute inset-0 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white border-2 border-indigo-700/50 rounded-3xl p-8 flex flex-col justify-between items-center text-center shadow-lg"
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)'
                  }}
                >
                  <div className="w-full flex items-center justify-between text-xs text-indigo-300">
                    <span className="font-semibold uppercase tracking-wider bg-white/10 px-2.5 py-1 rounded-md">
                      Mặt sau &bull; Nghĩa & Ví dụ
                    </span>
                    <span className="italic text-slate-400">Nhấn [Space] để lật lại</span>
                  </div>

                  <div className="space-y-4 my-auto max-w-lg">
                    {/* Nghĩa Tiếng Việt */}
                    <div className="space-y-1">
                      <span className="text-xs text-amber-300 uppercase tracking-widest font-bold">
                        Định nghĩa tiếng Việt
                      </span>
                      <h3 className="text-2xl sm:text-3xl font-extrabold text-amber-400">
                        {currentCard.meaning_vi}
                      </h3>
                    </div>

                    {/* Câu ví dụ song ngữ */}
                    {currentCard.example_en && (
                      <div className="bg-white/10 backdrop-blur-xs p-4 rounded-2xl border border-white/10 text-left space-y-1.5 text-xs sm:text-sm">
                        <p className="font-medium text-slate-100 italic">
                          "{currentCard.example_en}"
                        </p>
                        {currentCard.example_vi && (
                          <p className="text-indigo-200">
                            {currentCard.example_vi}
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          speak(currentCard.word, currentCard.audio_url);
                        }}
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded-full text-xs font-semibold transition cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Phát âm lại</span>
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-400">
                    Từ gốc: <strong className="text-white">{currentCard.word}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Các Nút Điều Khiển & Đánh Dấu Trạng Thái Dưới Thẻ */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              {/* Nút quay lại thẻ trước */}
              <button
                onClick={handlePrev}
                disabled={currentIndex === 0}
                className="w-full sm:w-auto inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 transition disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Thẻ trước (←)</span>
              </button>

              {/* 2 Nút Đánh Dấu Ghi Nhớ */}
              <div className="flex items-center space-x-3 w-full sm:w-auto">
                <button
                  onClick={() => handleMarkStatus('need_review')}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center space-x-1.5 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition cursor-pointer"
                >
                  <AlertCircle className="w-4 h-4" />
                  <span>Cần ôn tập lại</span>
                </button>

                <button
                  onClick={() => handleMarkStatus('mastered')}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center space-x-1.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Đã thuộc từ này</span>
                </button>
              </div>

              {/* Nút sang thẻ tiếp theo */}
              <button
                onClick={handleNext}
                disabled={currentIndex >= cards.length - 1}
                className="w-full sm:w-auto inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 transition disabled:opacity-40 cursor-pointer"
              >
                <span>Tiếp theo (→)</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default FlashcardStudyPage;
