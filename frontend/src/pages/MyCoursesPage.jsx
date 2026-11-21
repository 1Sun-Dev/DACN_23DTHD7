import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BookMarked, BookOpen, ArrowRight, Loader2, Award } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import courseService from '../services/courseService';

const MyCoursesPage = () => {
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMyCourses = async () => {
      setLoading(true);
      try {
        const data = await courseService.getMyCourses();
        setEnrolledCourses(data || []);
      } catch (err) {
        console.error('Fetch my courses error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMyCourses();
  }, []);

  const getThumbnailSrc = (thumbnailUrl) => {
    if (!thumbnailUrl) return null;
    if (thumbnailUrl.startsWith('http')) return thumbnailUrl;
    const backendBase = import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || 'http://localhost:5000';
    return `${backendBase}${thumbnailUrl}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-blue-600 text-white rounded-2xl shadow-xs">
            <BookMarked className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Khóa Học Của Tôi
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Danh sách các khóa học bạn đã đăng ký và đang tham gia học tập
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-2">
            <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
            <span className="text-sm text-slate-500">Đang tải khóa học của bạn...</span>
          </div>
        ) : enrolledCourses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
              <BookOpen className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">
              Bạn chưa đăng ký khóa học nào
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Khám phá danh sách khóa học đa dạng từ cơ bản đến nâng cao để bắt đầu hành trình học tập ngay hôm nay!
            </p>
            <Link
              to="/courses"
              className="inline-flex items-center space-x-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-xs transition"
            >
              <span>Khám phá khóa học ngay</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {enrolledCourses.map((item) => {
              const thumb = getThumbnailSrc(item.thumbnail_url);
              const progress = parseFloat(item.progress_percentage) || 0;

              return (
                <div
                  key={item.enrollment_id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between hover:shadow-md transition"
                >
                  <div>
                    <div className="h-44 bg-slate-100 relative overflow-hidden flex items-center justify-center">
                      {thumb ? (
                        <img src={thumb} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white">
                          <BookOpen className="w-10 h-10 opacity-70" />
                        </div>
                      )}
                      <span className="absolute top-3 left-3 bg-white/95 text-blue-700 text-xs font-bold px-2.5 py-1 rounded-md shadow-xs">
                        Trình độ {item.level}
                      </span>
                    </div>

                    <div className="p-5 space-y-3">
                      <h3 className="font-bold text-slate-900 text-base line-clamp-1">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-2">
                        {item.description || 'Tiếp tục bài giảng và hoàn thành lộ trình học tập.'}
                      </p>

                      {/* Progress Bar */}
                      <div className="space-y-1.5 pt-2">
                        <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                          <span>Tiến độ hoàn thành</span>
                          <span className="text-blue-600 font-bold">{progress}%</span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div
                            className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                            style={{ width: `${progress}%` }}
                          ></div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 pt-0">
                    <Link
                      to={`/courses/${item.course_id}`}
                      className="w-full inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-sm font-semibold rounded-xl transition"
                    >
                      <Award className="w-4 h-4" />
                      <span>Tiếp tục học ngay</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default MyCoursesPage;
