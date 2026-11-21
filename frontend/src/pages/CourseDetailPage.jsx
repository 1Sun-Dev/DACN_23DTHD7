import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  BookOpen,
  Layers,
  Clock,
  ArrowLeft,
  CheckCircle2,
  Video,
  FileText,
  Loader2,
  UserCheck,
  ChevronDown,
  Sparkles,
  PlayCircle
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import courseService from '../services/courseService';
import useAuth from '../hooks/useAuth';

const CourseDetailPage = () => {
  const { id } = useParams();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [openTopics, setOpenTopics] = useState({});

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      try {
        const data = await courseService.getCourseById(id);
        setCourse(data);

        // Mặc định mở tất cả các topics
        if (data.topics && data.topics.length > 0) {
          const initialOpen = {};
          data.topics.forEach((t, index) => {
            initialOpen[t.id || index] = true;
          });
          setOpenTopics(initialOpen);
        }
      } catch (err) {
        console.error('Fetch course detail error:', err);
        toast.error(err.message || 'Không thể tải thông tin khóa học');
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [id]);

  const toggleTopic = (topicKey) => {
    setOpenTopics((prev) => ({
      ...prev,
      [topicKey]: !prev[topicKey],
    }));
  };

  const handleEnroll = async () => {
    if (!isAuthenticated) {
      toast('Vui lòng đăng nhập để đăng ký khóa học', { icon: 'ℹ️' });
      navigate('/login', { state: { from: location } });
      return;
    }

    setEnrolling(true);
    try {
      await courseService.enrollCourse(id);
      toast.success('Đăng ký khóa học thành công! Bắt đầu học ngay.');
      setCourse((prev) => ({
        ...prev,
        is_enrolled: true,
      }));
    } catch (err) {
      console.error('Enroll error:', err);
      toast.error(err.message || 'Đăng ký không thành công');
    } finally {
      setEnrolling(false);
    }
  };

  const firstLesson = course?.topics?.flatMap((t) => t.lessons || [])?.[0];

  const handleLessonClick = (lessonId) => {
    if (course?.is_enrolled) {
      navigate(`/courses/${course.id}/lessons/${lessonId}`);
    } else {
      toast.error('Vui lòng đăng ký khóa học để bắt đầu học bài giảng này');
    }
  };

  const getThumbnailSrc = (thumbnailUrl) => {
    if (!thumbnailUrl) return null;
    if (thumbnailUrl.startsWith('http')) return thumbnailUrl;
    const backendBase = import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || 'http://localhost:5000';
    return `${backendBase}${thumbnailUrl}`;
  };

  const formatDuration = (seconds) => {
    if (!seconds) return '0 phút';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s > 0 ? `${m}p ${s}s` : `${m} phút`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center space-y-3">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          <span className="text-sm text-slate-500">Đang tải thông tin chi tiết khóa học...</span>
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar />
        <div className="max-w-2xl mx-auto py-20 px-4 text-center space-y-4">
          <h2 className="text-2xl font-bold text-slate-800">Không tìm thấy khóa học</h2>
          <p className="text-slate-500 text-sm">Khóa học bạn đang tìm kiếm có thể đã bị xóa hoặc không khả dụng.</p>
          <Link
            to="/courses"
            className="inline-flex items-center space-x-1 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại danh sách khóa học</span>
          </Link>
        </div>
      </div>
    );
  }

  const thumbSrc = getThumbnailSrc(course.thumbnail_url);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        {/* Back link */}
        <Link
          to="/courses"
          className="inline-flex items-center space-x-1.5 text-sm font-medium text-slate-500 hover:text-blue-600 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Tất cả khóa học</span>
        </Link>

        {/* Hero Card */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-3">
          {/* Thumbnail column */}
          <div className="h-64 md:h-auto bg-slate-100 relative flex items-center justify-center">
            {thumbSrc ? (
              <img
                src={thumbSrc}
                alt={course.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-blue-600 to-indigo-700 flex flex-col items-center justify-center text-white p-6 text-center">
                <BookOpen className="w-16 h-16 opacity-80 mb-3" />
                <span className="font-bold text-2xl">{course.level} English</span>
              </div>
            )}
            <span className="absolute top-4 left-4 bg-white/90 text-blue-800 text-xs font-bold px-3 py-1 rounded-full shadow-xs backdrop-blur-xs">
              Trình độ {course.level}
            </span>
          </div>

          {/* Details column */}
          <div className="p-6 md:p-8 md:col-span-2 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight">
                {course.title}
              </h1>
              <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                {course.description || 'Khóa học được biên soạn chi tiết giúp học viên tiếp thu từ cơ bản đến nâng cao.'}
              </p>
            </div>

            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div className="flex items-center space-x-6 text-xs text-slate-500">
                <div className="flex items-center space-x-1.5">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span>{course.total_lessons || 0} bài giảng</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>Học theo lộ trình CEFR</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3">
                {course.is_enrolled ? (
                  <>
                    <div className="inline-flex items-center space-x-2 px-4 py-2.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl font-semibold text-sm">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      <span>Đã đăng ký</span>
                    </div>
                    {firstLesson && (
                      <button
                        onClick={() => navigate(`/courses/${course.id}/lessons/${firstLesson.id}`)}
                        className="inline-flex items-center space-x-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-semibold text-sm shadow-sm transition cursor-pointer"
                      >
                        <PlayCircle className="w-4 h-4" />
                        <span>Vào học ngay</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    onClick={handleEnroll}
                    disabled={enrolling}
                    className="inline-flex items-center space-x-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-semibold text-sm shadow-sm transition disabled:opacity-50 cursor-pointer"
                  >
                    {enrolling ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang xử lý đăng ký...</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-4 h-4" />
                        <span>Đăng ký học ngay (Miễn phí)</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Curriculum Section */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Mục lục khóa học</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Chương trình học gồm các chủ đề và bài giảng đa phương tiện
              </p>
            </div>
            <div className="text-xs font-semibold text-blue-600 bg-blue-50 px-3 py-1 rounded-full">
              {course.topics?.length || 0} Chương / Chủ đề
            </div>
          </div>

          {/* Topics and Lessons Accordion */}
          {course.topics && course.topics.length > 0 ? (
            <div className="space-y-3">
              {course.topics.map((topic, index) => {
                const topicKey = topic.id || index;
                const isOpen = openTopics[topicKey];

                return (
                  <div
                    key={topicKey}
                    className="border border-slate-200 rounded-2xl overflow-hidden transition"
                  >
                    <button
                      onClick={() => toggleTopic(topicKey)}
                      className="w-full px-5 py-4 bg-slate-50/80 hover:bg-slate-100 flex items-center justify-between text-left cursor-pointer transition"
                    >
                      <div className="flex items-center space-x-3">
                        <span className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center">
                          {index + 1}
                        </span>
                        <h4 className="font-semibold text-slate-900 text-sm sm:text-base">
                          {topic.title}
                        </h4>
                      </div>

                      <div className="flex items-center space-x-3 text-xs text-slate-500">
                        <span>{topic.lessons?.length || 0} bài giảng</span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            isOpen ? 'transform rotate-180' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="divide-y divide-slate-100 bg-white">
                        {topic.lessons && topic.lessons.length > 0 ? (
                          topic.lessons.map((lesson, lIdx) => (
                            <div
                              key={lesson.id || lIdx}
                              onClick={() => handleLessonClick(lesson.id)}
                              className="px-6 py-3.5 flex items-center justify-between text-sm hover:bg-blue-50/60 cursor-pointer transition group"
                            >
                              <div className="flex items-center space-x-3">
                                {lesson.video_url ? (
                                  <Video className="w-4 h-4 text-blue-600 shrink-0 group-hover:scale-110 transition" />
                                ) : (
                                  <FileText className="w-4 h-4 text-emerald-600 shrink-0 group-hover:scale-110 transition" />
                                )}
                                <span className="font-medium text-slate-800 group-hover:text-blue-600 transition">
                                  {lesson.title}
                                </span>
                              </div>

                              <div className="flex items-center space-x-3 text-xs text-slate-400">
                                <div className="flex items-center space-x-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>{formatDuration(lesson.duration_seconds)}</span>
                                </div>
                                <span className="text-xs text-blue-600 opacity-0 group-hover:opacity-100 font-semibold transition">
                                  {course.is_enrolled ? 'Học bài' : 'Xem chi tiết'} &rarr;
                                </span>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="px-6 py-4 text-xs text-slate-400 italic">
                            Chưa có bài giảng trong chủ đề này.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-slate-500 text-sm">
              Nội dung bài giảng của khóa học đang được cập nhật.
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default CourseDetailPage;
