import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search, BookOpen, Layers, ArrowRight, Loader2, Sparkles, Filter } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import courseService from '../services/courseService';

const LEVELS = ['Tất cả', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'TOEIC', 'IELTS'];

const LEVEL_COLORS = {
  A1: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  A2: 'bg-teal-100 text-teal-700 border-teal-200',
  B1: 'bg-blue-100 text-blue-700 border-blue-200',
  B2: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  C1: 'bg-purple-100 text-purple-700 border-purple-200',
  C2: 'bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200',
  TOEIC: 'bg-amber-100 text-amber-800 border-amber-200',
  IELTS: 'bg-rose-100 text-rose-800 border-rose-200',
};

const CoursesPage = () => {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('Tất cả');
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 6,
    total: 0,
    totalPages: 1,
  });

  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      try {
        const levelParam = selectedLevel === 'Tất cả' ? '' : selectedLevel;
        const res = await courseService.getCourses({
          keyword: searchTerm,
          level: levelParam,
          page: currentPage,
          limit: 6,
        });

        if (isMounted) {
          setCourses(res.data || []);
          if (res.pagination) {
            setPagination({
              page: res.pagination.page,
              limit: res.pagination.limit,
              total: res.pagination.total,
              totalPages: res.pagination.totalPages,
            });
          }
        }
      } catch (err) {
        console.error('Fetch courses error:', err);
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
  }, [searchTerm, selectedLevel, currentPage]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setLoading(true);
    setCurrentPage(1);
    setSearchTerm(keyword);
  };

  const handleLevelChange = (lvl) => {
    setLoading(true);
    setCurrentPage(1);
    setSelectedLevel(lvl);
  };

  const handlePageChange = (newPage) => {
    setLoading(true);
    setCurrentPage(newPage);
  };

  const getThumbnailSrc = (thumbnailUrl) => {
    if (!thumbnailUrl) return null;
    if (thumbnailUrl.startsWith('http')) return thumbnailUrl;
    const backendBase = import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || 'http://localhost:5000';
    return `${backendBase}${thumbnailUrl}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        {/* Banner Section */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 rounded-3xl p-8 sm:p-10 text-white shadow-md relative overflow-hidden">
          <div className="relative z-10 max-w-2xl space-y-3">
            <div className="inline-flex items-center space-x-1.5 bg-white/20 px-3 py-1 rounded-full text-xs font-medium backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Khóa học chuẩn khung tham chiếu CEFR &amp; Chứng chỉ</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Khám Phá Các Khóa Học Tiếng Anh
            </h1>
            <p className="text-blue-100 text-sm sm:text-base leading-relaxed">
              Lộ trình học bài bản từ sơ cấp (A1) đến thành thạo (C2), luyện thi TOEIC và IELTS
              kèm hệ thống bài giảng đa phương tiện trực quan.
            </p>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Search className="w-5 h-5" />
              </div>
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm kiếm khóa học theo tiêu đề hoặc nội dung..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center space-x-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-xl transition shadow-xs cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>Tìm kiếm</span>
            </button>
          </form>

          {/* Level Filter Pills */}
          <div className="flex items-center space-x-2 pt-2 overflow-x-auto pb-1 scrollbar-none">
            <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider shrink-0 mr-1">
              <Filter className="w-3.5 h-3.5" />
              <span>Trình độ:</span>
            </div>
            {LEVELS.map((lvl) => {
              const active = selectedLevel === lvl;
              return (
                <button
                  key={lvl}
                  onClick={() => handleLevelChange(lvl)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition shrink-0 cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </div>

        {/* Course Cards Grid */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <span className="text-sm text-slate-500">Đang tải danh sách khóa học...</span>
          </div>
        ) : courses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
              <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">Không tìm thấy khóa học nào</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Không có khóa học nào phù hợp với từ khóa &ldquo;{searchTerm}&rdquo; hoặc bộ lọc trình độ hiện tại. Vui lòng thử từ khóa khác.
            </p>
            <button
              onClick={() => {
                setLoading(true);
                setKeyword('');
                setSearchTerm('');
                setSelectedLevel('Tất cả');
                setCurrentPage(1);
              }}
              className="inline-flex items-center px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => {
              const badgeClass = LEVEL_COLORS[course.level] || 'bg-slate-100 text-slate-700 border-slate-200';
              const thumbSrc = getThumbnailSrc(course.thumbnail_url);

              return (
                <div
                  key={course.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition duration-200 flex flex-col overflow-hidden group"
                >
                  {/* Thumbnail / Header */}
                  <div className="h-48 w-full bg-slate-100 relative overflow-hidden flex items-center justify-center">
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={course.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 flex flex-col items-center justify-center text-white p-4 text-center">
                        <BookOpen className="w-12 h-12 opacity-80 mb-2" />
                        <span className="font-bold text-lg">{course.level} English</span>
                      </div>
                    )}
                    <span
                      className={`absolute top-3 left-3 text-xs font-bold px-2.5 py-1 rounded-md border shadow-xs ${badgeClass}`}
                    >
                      {course.level}
                    </span>
                  </div>

                  {/* Body Content */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <h3 className="font-bold text-slate-900 text-lg leading-snug line-clamp-1 group-hover:text-blue-600 transition">
                        {course.title}
                      </h3>
                      <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {course.description || 'Khóa học cung cấp kiến thức nền tảng và bài tập thực hành toàn diện.'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <div className="flex items-center space-x-1.5 font-medium">
                        <Layers className="w-4 h-4 text-blue-600" />
                        <span>{course.total_lessons || 0} bài giảng</span>
                      </div>

                      <Link
                        to={`/courses/${course.id}`}
                        className="inline-flex items-center space-x-1 font-semibold text-blue-600 hover:text-blue-700"
                      >
                        <span>Chi tiết</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-center space-x-2 pt-4">
            <button
              disabled={pagination.page <= 1}
              onClick={() => handlePageChange(pagination.page - 1)}
              className="px-4 py-2 border border-slate-200 rounded-xl text-sm font-medium bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
            >
              Trang trước
            </button>

            <span className="text-sm font-medium text-slate-600 px-3">
              Trang {pagination.page} / {pagination.totalPages}
            </span>

            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => handlePageChange(pagination.page + 1)}
              className="px-4 py-2 border border-slate-200 rounded-xl text-sm font-medium bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
            >
              Trang sau
            </button>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default CoursesPage;
