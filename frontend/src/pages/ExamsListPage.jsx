import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileQuestion,
  Clock,
  Award,
  Search,
  Loader2,
  Sparkles,
  ArrowRight,
  History,
  BookOpen
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import examService from '../services/examService';
import useAuth from '../hooks/useAuth';

const EXAM_TYPES = [
  { id: 'all', label: 'Tất cả đề thi' },
  { id: 'placement_test', label: 'Kiểm tra đầu vào (Placement)' },
  { id: 'mock_toeic', label: 'Thi thử TOEIC' },
  { id: 'course_final', label: 'Kiểm tra kết khóa' },
];

const TYPE_BADGES = {
  placement_test: {
    label: 'Kiểm tra đầu vào',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-200'
  },
  mock_toeic: {
    label: 'Thi thử TOEIC',
    className: 'bg-indigo-100 text-indigo-800 border-indigo-200'
  },
  course_final: {
    label: 'Kiểm tra kết khóa',
    className: 'bg-amber-100 text-amber-800 border-amber-200'
  }
};

const ExamsListPage = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [exams, setExams] = useState([]);
  const [historyList, setHistoryList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 9, total: 0, totalPages: 1 });

  // Load danh sách đề thi hoặc lịch sử
  useEffect(() => {
    let isMounted = true;

    const fetchData = async () => {
      setLoading(true);
      try {
        if (activeTab === 'history') {
          if (!isAuthenticated) {
            if (isMounted) setLoading(false);
            return;
          }
          const res = await examService.getMyHistory({ page: pagination.page, limit: 10 });
          if (isMounted) {
            setHistoryList(res.data || []);
            if (res.pagination) {
              setPagination({
                page: res.pagination.page,
                limit: res.pagination.limit,
                total: res.pagination.total,
                totalPages: res.pagination.totalPages
              });
            }
          }
        } else {
          const typeParam = activeTab === 'all' ? '' : activeTab;
          const res = await examService.getExams({
            exam_type: typeParam,
            keyword: searchTerm,
            page: pagination.page,
            limit: 9
          });
          if (isMounted) {
            setExams(res.data || []);
            if (res.pagination) {
              setPagination({
                page: res.pagination.page,
                limit: res.pagination.limit,
                total: res.pagination.total,
                totalPages: res.pagination.totalPages
              });
            }
          }
        }
      } catch (err) {
        console.error('Lỗi tải dữ liệu kỳ thi:', err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchData();

    return () => {
      isMounted = false;
    };
  }, [activeTab, searchTerm, pagination.page, isAuthenticated]);

  const handleSearch = (e) => {
    e.preventDefault();
    setSearchTerm(keyword);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handleStartExam = (examId) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    navigate(`/exams/${examId}/room`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        {/* Banner Section */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-900 rounded-3xl p-8 sm:p-10 text-white shadow-md relative overflow-hidden">
          <div className="relative z-10 max-w-2xl space-y-3">
            <div className="inline-flex items-center space-x-1.5 bg-white/20 px-3 py-1 rounded-full text-xs font-medium backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Đề thi chuẩn hóa TOEIC & Kiểm tra trình độ CEFR</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Trung Tâm Đề Thi & Kiểm Tra Năng Lực
            </h1>
            <p className="text-indigo-100 text-sm sm:text-base leading-relaxed">
              Làm bài kiểm tra đầu vào miễn phí để nhận gợi ý lộ trình học phù hợp, hoặc thử sức với
              các bộ đề thi thử TOEIC bấm giờ chuẩn quy cách quốc tế.
            </p>
          </div>
        </div>

        {/* Tab & Filter Bar */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Tabs */}
            <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
              {EXAM_TYPES.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setPagination((prev) => ({ ...prev, page: 1 }));
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              {isAuthenticated && (
                <button
                  onClick={() => {
                    setActiveTab('history');
                    setPagination((prev) => ({ ...prev, page: 1 }));
                  }}
                  className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    activeTab === 'history'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Lịch sử làm bài</span>
                </button>
              )}
            </div>

            {/* Search Input (Only for exam listing) */}
            {activeTab !== 'history' && (
              <form onSubmit={handleSearch} className="flex items-center space-x-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="Tìm tên đề thi..."
                    className="w-48 sm:w-60 pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-xl transition cursor-pointer"
                >
                  Tìm
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Content Section */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <span className="text-xs text-slate-500 font-medium">Đang tải dữ liệu kỳ thi...</span>
          </div>
        ) : activeTab === 'history' ? (
          /* TAB LỊCH SỬ LÀM BÀI */
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
                <History className="w-4 h-4 text-blue-600" />
                <span>Lịch Sử Thi Của Bạn</span>
              </h3>
              <span className="text-xs text-slate-500">Tổng cộng {pagination.total} lượt thi</span>
            </div>

            {historyList.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <FileQuestion className="w-10 h-10 text-slate-300 mx-auto" />
                <h4 className="font-bold text-slate-700 text-sm">Bạn chưa tham gia bài thi nào</h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Hãy chọn một bài kiểm tra đầu vào hoặc đề thi thử TOEIC để đánh giá năng lực của mình.
                </p>
                <button
                  onClick={() => setActiveTab('all')}
                  className="inline-flex items-center space-x-1 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition cursor-pointer"
                >
                  <span>Khám phá đề thi</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                      <th className="p-3">Tên đề thi</th>
                      <th className="p-3">Loại đề</th>
                      <th className="p-3">Ngày thi</th>
                      <th className="p-3">Điểm số</th>
                      <th className="p-3">Số câu đúng</th>
                      <th className="p-3">Xếp hạng / Trạng thái</th>
                      <th className="p-3 text-right">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyList.map((item) => {
                      const typeBadge = TYPE_BADGES[item.exam_type] || {
                        label: item.exam_type,
                        className: 'bg-slate-100 text-slate-700'
                      };
                      const formattedDate = new Date(item.started_at).toLocaleString('vi-VN', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      });

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition">
                          <td className="p-3 font-bold text-slate-900">{item.exam_title}</td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${typeBadge.className}`}
                            >
                              {typeBadge.label}
                            </span>
                          </td>
                          <td className="p-3 text-slate-500">{formattedDate}</td>
                          <td className="p-3 font-extrabold text-blue-600 text-sm">
                            {item.score !== null ? `${Number(item.score)} điểm` : 'Đang làm'}
                          </td>
                          <td className="p-3 font-medium text-slate-700">
                            {item.correct_count !== null
                              ? `${item.correct_count} / ${item.total_questions || '?'}`
                              : '—'}
                          </td>
                          <td className="p-3">
                            {item.status === 'in_progress' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                                Đang làm
                              </span>
                            ) : item.status === 'timeout' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                                Hết giờ
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                                Hoàn thành
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            {item.status !== 'in_progress' ? (
                              <Link
                                to={`/exams/attempts/${item.id}/result`}
                                className="inline-flex items-center space-x-1 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold rounded-lg transition"
                              >
                                <span>Xem kết quả</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            ) : (
                              <button
                                onClick={() => navigate(`/exams/${item.exam_id}/room`)}
                                className="inline-flex items-center space-x-1 px-3 py-1.5 bg-amber-50 text-amber-700 hover:bg-amber-100 font-semibold rounded-lg transition cursor-pointer"
                              >
                                <span>Tiếp tục</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : exams.length === 0 ? (
          /* EMPTY STATE CHO DANH SÁCH ĐỀ THI */
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
              <FileQuestion className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">Không tìm thấy đề thi nào</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Hiện chưa có đề thi nào phù hợp với bộ lọc đã chọn. Vui lòng thử danh mục khác.
            </p>
            <button
              onClick={() => {
                setActiveTab('all');
                setKeyword('');
                setSearchTerm('');
              }}
              className="inline-flex items-center px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        ) : (
          /* DANH SÁCH CARDS ĐỀ THI */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {exams.map((exam) => {
              const typeBadge = TYPE_BADGES[exam.exam_type] || {
                label: exam.exam_type,
                className: 'bg-slate-100 text-slate-700'
              };

              return (
                <div
                  key={exam.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition duration-200 flex flex-col justify-between overflow-hidden group"
                >
                  <div className="p-6 space-y-4">
                    {/* Header: Badge & Questions count */}
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-md border shadow-xs ${typeBadge.className}`}
                      >
                        {typeBadge.label}
                      </span>
                      <div className="flex items-center space-x-1 text-xs text-slate-500 font-medium">
                        <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                        <span>{exam.total_questions} câu</span>
                      </div>
                    </div>

                    {/* Title & Description */}
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-slate-900 text-lg leading-snug group-hover:text-blue-600 transition">
                        {exam.title}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                        {exam.description || 'Bộ đề thi trực tuyến rèn luyện kỹ năng nghe và đọc theo tiêu chuẩn quốc tế.'}
                      </p>
                    </div>

                    {/* Metadata: Thời gian & Điểm sàn */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                      <div className="flex items-center space-x-1.5">
                        <Clock className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span>{exam.duration_minutes} phút</span>
                      </div>
                      <div className="flex items-center space-x-1.5">
                        <Award className="w-4 h-4 text-amber-500 shrink-0" />
                        <span>Đạt: {exam.pass_score || 0} điểm</span>
                      </div>
                    </div>
                  </div>

                  {/* Action Button */}
                  <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-400">
                      Chấm điểm tự động & giải thích
                    </span>
                    <button
                      onClick={() => handleStartExam(exam.id)}
                      className="inline-flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                    >
                      <span>Vào thi ngay</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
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
              onClick={() => setPagination((prev) => ({ ...prev, page: prev.page - 1 }))}
              className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
            >
              Trang trước
            </button>
            <span className="text-xs font-medium text-slate-600 px-3">
              Trang {pagination.page} / {pagination.totalPages}
            </span>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
              className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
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

export default ExamsListPage;
