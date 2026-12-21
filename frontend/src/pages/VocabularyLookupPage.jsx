import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Search,
  Volume2,
  CheckCircle2,
  Sparkles,
  BookOpen,
  Loader2,
  ChevronLeft,
  ChevronRight,
  RotateCcw
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import vocabService from '../services/vocabService';
import courseService from '../services/courseService';
import useAuth from '../hooks/useAuth';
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

const VocabularyLookupPage = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [vocabularies, setVocabularies] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  // Bộ lọc tìm kiếm
  const [keyword, setKeyword] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'mastered', 'need_review'
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Load danh sách khóa học để làm bộ lọc chủ đề
  useEffect(() => {
    const fetchCourses = async () => {
      try {
        const res = await courseService.getCourses({ limit: 50 });
        setCourses(res.items || res.data || []);
      } catch (err) {
        console.warn('Không thể tải danh sách khóa học:', err.message);
      }
    };
    fetchCourses();
  }, []);

  // Lấy dữ liệu từ vựng
  useEffect(() => {
    let isMounted = true;

    const fetchVocabularies = async () => {
      setLoading(true);
      try {
        const params = {
          page,
          limit: 12,
          keyword: keyword.trim() || undefined,
          courseId: selectedCourseId || undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined
        };

        const res = await vocabService.getVocabularies(params);
        if (isMounted) {
          setVocabularies(res.items || []);
          setTotalPages(res.totalPages || 1);
          setTotalCount(res.totalCount || 0);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải từ vựng:', err);
          toast.error(err.message || 'Không thể tải danh sách từ vựng');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchVocabularies();

    return () => {
      isMounted = false;
    };
  }, [page, keyword, selectedCourseId, statusFilter]);

  // Đánh dấu nhanh trạng thái từ vựng
  const handleToggleStatus = async (vocabId, currentStatus) => {
    if (!isAuthenticated) {
      toast('Vui lòng đăng nhập để lưu trạng thái ghi nhớ từ vựng', { icon: '🔒' });
      navigate('/login');
      return;
    }

    const nextStatus = currentStatus === 'mastered' ? 'need_review' : 'mastered';
    try {
      await vocabService.markStatus(vocabId, nextStatus);
      toast.success(
        nextStatus === 'mastered' ? 'Đã đánh dấu thuộc từ này 🎉' : 'Đã đưa vào danh sách cần ôn tập 📝'
      );
      setVocabularies((prev) =>
        prev.map((v) => (v.id === vocabId ? { ...v, user_status: nextStatus } : v))
      );
    } catch (err) {
      toast.error(err.message || 'Lỗi cập nhật trạng thái');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {/* Banner tiêu đề & Nút dẫn tới Flashcard */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-sky-600 rounded-3xl p-6 sm:p-8 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center space-x-2 bg-white/15 backdrop-blur-md px-3 py-1 rounded-full text-xs font-semibold text-blue-100">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Kho Từ Vựng & Flashcard Thông Minh</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Tra Cứu Từ Điển & Ôn Luyện Từ Vựng
            </h1>
            <p className="text-blue-100 text-sm max-w-xl">
              Học phát âm chuẩn quốc tế IPA, xem ngữ cảnh ví dụ sinh động và đánh dấu từ vựng để ôn tập qua thẻ lật Flashcard 3D.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/flashcards"
              className="inline-flex items-center space-x-2 px-5 py-3 bg-amber-400 hover:bg-amber-300 active:bg-amber-500 text-slate-900 rounded-2xl font-bold text-sm shadow-md transition transform hover:-translate-y-0.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Học Flashcard Ngay</span>
            </Link>
          </div>
        </div>

        {/* Khung Bộ Lọc & Tìm Kiếm */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Input tìm kiếm */}
            <div className="relative md:col-span-5">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tra cứu từ tiếng Anh hoặc nghĩa tiếng Việt..."
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
              />
            </div>

            {/* Lọc theo Khóa học */}
            <div className="md:col-span-4">
              <select
                value={selectedCourseId}
                onChange={(e) => {
                  setSelectedCourseId(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
              >
                <option value="">Tất cả khóa học</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.level})
                  </option>
                ))}
              </select>
            </div>

            {/* Lọc theo Trạng thái học */}
            <div className="md:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
              >
                <option value="all">Tất cả trạng thái</option>
                {isAuthenticated && (
                  <>
                    <option value="need_review">Chưa thuộc (Cần ôn tập)</option>
                    <option value="mastered">Đã thuộc</option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
            <span>Tìm thấy <strong className="text-slate-800">{totalCount}</strong> từ vựng phù hợp</span>
            {keyword && (
              <button
                onClick={() => setKeyword('')}
                className="text-blue-600 hover:underline cursor-pointer"
              >
                Xóa từ khóa tìm kiếm
              </button>
            )}
          </div>
        </div>

        {/* Lưới Thẻ Từ Vựng */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <span className="text-sm text-slate-500 font-medium">Đang tải danh sách từ vựng...</span>
          </div>
        ) : vocabularies.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl mx-auto flex items-center justify-center">
              <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">Không tìm thấy từ vựng nào</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Không có từ vựng nào khớp với từ khóa hoặc bộ lọc đã chọn. Hãy thử tìm với từ khác hoặc xóa bộ lọc.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {vocabularies.map((vocab) => {
              const isMastered = vocab.user_status === 'mastered';
              const imgUrl = getFullMediaUrl(vocab.image_url);

              return (
                <div
                  key={vocab.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md hover:border-blue-300 transition duration-200 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    {/* Header Thẻ: Word + Pronunciation Button */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center space-x-2">
                          <h3 className="text-xl font-bold text-slate-900">{vocab.word}</h3>
                          {vocab.part_of_speech && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 italic">
                              {vocab.part_of_speech}
                            </span>
                          )}
                        </div>

                        {vocab.ipa && (
                          <div className="text-xs font-mono text-blue-600 mt-0.5">
                            {vocab.ipa}
                          </div>
                        )}
                      </div>

                      {/* Nút loa phát âm IPA */}
                      <button
                        onMouseEnter={() => prefetchPronunciation(vocab.word, vocab.audio_url)}
                        onClick={() => speak(vocab.word, vocab.audio_url)}
                        title="Phát âm từ vựng"
                        className="p-2 text-blue-600 hover:text-white hover:bg-blue-600 active:scale-95 bg-blue-50 rounded-xl transition cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Hình ảnh minh họa (nếu có) */}
                    {imgUrl && (
                      <div className="w-full h-32 rounded-xl overflow-hidden bg-slate-100 border border-slate-100">
                        <img
                          src={imgUrl}
                          alt={vocab.word}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    )}

                    {/* Nghĩa Tiếng Việt */}
                    <div className="text-sm font-semibold text-slate-800 bg-amber-50/70 border border-amber-200/70 rounded-xl px-3 py-2 text-amber-900">
                      {vocab.meaning_vi}
                    </div>

                    {/* Ví dụ minh họa */}
                    {vocab.example_en && (
                      <div className="text-xs space-y-1 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <p className="text-slate-700 italic">"{vocab.example_en}"</p>
                        {vocab.example_vi && (
                          <p className="text-slate-500">{vocab.example_vi}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Footer Thẻ: Chủ đề & Trạng thái ghi nhớ */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-400 truncate max-w-[150px]">
                      {vocab.course_title || 'Từ vựng chung'}
                    </span>

                    {/* Nút bấm đánh dấu trạng thái */}
                    <button
                      onClick={() => handleToggleStatus(vocab.id, vocab.user_status)}
                      className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                        isMastered
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                          : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isMastered ? 'Đã thuộc' : 'Cần ôn tập'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Phân Trang */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center space-x-2 pt-6">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="text-xs font-semibold px-4 py-2 bg-white border border-slate-200 rounded-xl">
              Trang {page} / {totalPages}
            </span>

            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default VocabularyLookupPage;
