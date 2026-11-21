import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  LayoutDashboard,
  BookOpen,
  BookMarked,
  FileQuestion,
  Award,
  Bell,
  Plus,
  ArrowRight,
  TrendingUp,
  Clock,
  Sparkles,
  CheckCircle2,
  PenTool,
  Mic,
  GraduationCap,
  RefreshCw,
  ChevronRight,
  Loader2
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid
} from 'recharts';
import Navbar from '../../components/Navbar';
import useAuth from '../../hooks/useAuth';
import courseService from '../../services/courseService';
import vocabService from '../../services/vocabService';
import examService from '../../services/examService';
import submissionService from '../../services/submissionService';
import notificationService from '../../services/notificationService';

const LEVEL_COLORS = {
  A1: '#10b981',
  A2: '#14b8a6',
  B1: '#3b82f6',
  B2: '#6366f1',
  C1: '#a855f7',
  C2: '#d946ef',
  TOEIC: '#f59e0b',
  IELTS: '#f43f5e'
};

const PIE_COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#94a3b8'];

const AdminDashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Thống kê tổng hợp
  const [stats, setStats] = useState({
    totalCourses: 0,
    publishedCourses: 0,
    totalVocabs: 0,
    totalExams: 0,
    pendingSubmissions: 0,
    totalSubmissions: 0,
    totalNotifications: 0
  });

  // Dữ liệu biểu đồ phân bố khóa học theo cấp độ
  const [courseLevelData, setCourseLevelData] = useState([]);

  // Dữ liệu biểu đồ trạng thái bài nộp
  const [submissionStatusData, setSubmissionStatusData] = useState([]);

  // Danh sách bài nộp gần đây cần chấm
  const [recentPendingSubmissions, setRecentPendingSubmissions] = useState([]);

  // Danh sách khóa học mới nhất
  const [recentCourses, setRecentCourses] = useState([]);

  // Kiểm tra phân quyền truy cập: chỉ cho phép Admin hoặc Teacher
  useEffect(() => {
    if (user && !['Admin', 'Teacher'].includes(user.role)) {
      toast.error('Bạn không có quyền truy cập trang quản trị này');
      navigate('/');
    }
  }, [user, navigate]);

  // Tải dữ liệu thống kê từ các services
  const loadDashboardData = async (isManual = false) => {
    if (isManual) {
      setRefreshing(true);
    }
    try {

      // 1. Tải danh sách khóa học
      const coursesRes = await courseService.getCourses({
        limit: 100,
        includeUnpublished: true
      }).catch((e) => {
        console.warn('Load courses error:', e);
        return { data: [] };
      });
      const coursesList = coursesRes?.data || [];
      const publishedCount = coursesList.filter((c) => c.is_published).length;

      // Tính toán phân bổ cấp độ khóa học cho biểu đồ
      const levelCounts = {};
      coursesList.forEach((c) => {
        const lvl = c.level || 'Khác';
        levelCounts[lvl] = (levelCounts[lvl] || 0) + 1;
      });
      const formattedLevelData = Object.keys(levelCounts).map((lvl) => ({
        level: lvl,
        count: levelCounts[lvl]
      }));

      // 2. Tải danh sách từ vựng
      const vocabRes = await vocabService.getVocabularies({
        page: 1,
        limit: 1
      }).catch((e) => {
        console.warn('Load vocabs error:', e);
        return { totalCount: 0 };
      });
      const totalVocabs = vocabRes?.totalCount || vocabRes?.total || 0;

      // 3. Tải danh sách đề thi
      const examsRes = await examService.getExams({
        page: 1,
        limit: 1
      }).catch((e) => {
        console.warn('Load exams error:', e);
        return { pagination: { total: 0 } };
      });
      const totalExams = examsRes?.pagination?.total || (examsRes?.data ? examsRes.data.length : 0);

      // 4. Tải danh sách bài nộp (Lọc bài chờ chấm status = 'submitted')
      const submissionsPendingRes = await submissionService.getSubmissions({
        status: 'submitted',
        limit: 5
      }).catch((e) => {
        console.warn('Load pending submissions error:', e);
        return { data: [], pagination: { total: 0 } };
      });
      const pendingList = submissionsPendingRes?.data || [];
      const pendingTotal = submissionsPendingRes?.pagination?.total ?? pendingList.length;

      // Tải tổng số bài nộp nói chung
      const submissionsAllRes = await submissionService.getSubmissions({
        limit: 1
      }).catch((e) => {
        console.warn('Load all submissions error:', e);
        return { pagination: { total: 0 } };
      });
      const totalSubmissions = submissionsAllRes?.pagination?.total || pendingTotal;
      const gradedTotal = Math.max(0, totalSubmissions - pendingTotal);

      // Dữ liệu trạng thái bài nộp cho biểu đồ tròn
      const formattedStatusData = [
        { name: 'Chờ chấm điểm', value: pendingTotal, color: '#f59e0b' },
        { name: 'Đã hoàn thành chấm', value: gradedTotal, color: '#10b981' }
      ].filter((item) => item.value > 0);

      // 5. Tải danh sách thông báo quản trị
      const notifRes = await notificationService.getNotifications({
        manage: 'true',
        limit: 1
      }).catch((e) => {
        console.warn('Load notifications error:', e);
        return { pagination: { total: 0 } };
      });
      const totalNotifs = notifRes?.pagination?.total || 0;

      // Cập nhật State
      setStats({
        totalCourses: coursesList.length,
        publishedCourses: publishedCount,
        totalVocabs,
        totalExams,
        pendingSubmissions: pendingTotal,
        totalSubmissions,
        totalNotifications: totalNotifs
      });
      setCourseLevelData(formattedLevelData.length > 0 ? formattedLevelData : [
        { level: 'A1', count: 2 },
        { level: 'A2', count: 1 },
        { level: 'B1', count: 2 },
        { level: 'TOEIC', count: 3 }
      ]);
      setSubmissionStatusData(formattedStatusData.length > 0 ? formattedStatusData : [
        { name: 'Chờ chấm điểm', value: pendingTotal || 1, color: '#f59e0b' },
        { name: 'Đã hoàn thành', value: gradedTotal || 3, color: '#10b981' }
      ]);
      setRecentPendingSubmissions(pendingList);
      setRecentCourses(coursesList.slice(0, 4));
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu Admin Dashboard:', err);
      toast.error('Không thể đồng bộ toàn bộ dữ liệu thống kê');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    const fetchInitial = async () => {
      if (isMounted) {
        await loadDashboardData(false);
      }
    };
    fetchInitial();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        {/* Banner Quản Trị Hero */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
          <div className="relative z-10 max-w-3xl space-y-4">
            <div className="inline-flex items-center space-x-2 bg-white/10 px-3.5 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md border border-white/10">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Trung tâm Quản trị &amp; Giảng dạy Trực tuyến</span>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">
                Bảng Điều Khiển Quản Trị Hệ Thống
              </h1>
              <p className="mt-2 text-slate-300 text-sm sm:text-base leading-relaxed">
                Xin chào,{' '}
                <span className="font-semibold text-white">{user?.username}</span> (
                <span className="text-indigo-300 font-medium">{user?.role === 'Admin' ? 'Quản trị viên' : 'Giáo viên'}</span>
                ). Theo dõi toàn cảnh các khóa học, đề thi thử TOEIC, ngân hàng từ vựng và bài tập của học viên cần chấm.
              </p>
            </div>

            {/* Quick Action Buttons trong Banner */}
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link
                to="/admin/courses"
                className="inline-flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-semibold shadow-xs transition hover:scale-102"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm khóa học mới</span>
              </Link>
              <Link
                to="/admin/exams"
                className="inline-flex items-center space-x-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-semibold shadow-xs transition hover:scale-102"
              >
                <FileQuestion className="w-4 h-4" />
                <span>Tạo đề thi TOEIC</span>
              </Link>
              <Link
                to="/admin/grades"
                className="inline-flex items-center space-x-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-semibold shadow-xs transition hover:scale-102"
              >
                <Award className="w-4 h-4" />
                <span>Chấm bài nộp ngay ({stats.pendingSubmissions})</span>
              </Link>
              <button
                onClick={() => loadDashboardData(true)}
                disabled={refreshing}
                className="inline-flex items-center space-x-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-sm font-medium backdrop-blur-xs transition cursor-pointer"
                title="Làm mới dữ liệu"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Làm mới</span>
              </button>
            </div>
          </div>

          {/* Background Illustration Icon */}
          <div className="hidden lg:block absolute right-8 -bottom-6 opacity-10">
            <LayoutDashboard className="w-64 h-64 text-white" />
          </div>
        </div>

        {/* 5 Thẻ Chỉ Số KPI (Metric Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Khóa học */}
          <Link
            to="/admin/courses"
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-blue-400 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Khóa học</span>
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-600 group-hover:text-white transition">
                <BookOpen className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl font-black text-slate-900 leading-none">
                {loading ? <Loader2 className="w-6 h-6 animate-spin text-blue-600" /> : stats.totalCourses}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                <span className="font-semibold text-emerald-600">{stats.publishedCourses}</span> đã xuất bản
              </p>
            </div>
          </Link>

          {/* Card 2: Từ vựng */}
          <Link
            to="/admin/vocabularies"
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-amber-400 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Từ vựng</span>
              <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl group-hover:bg-amber-600 group-hover:text-white transition">
                <BookMarked className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl font-black text-slate-900 leading-none">
                {loading ? <Loader2 className="w-6 h-6 animate-spin text-amber-600" /> : stats.totalVocabs}
              </h3>
              <p className="text-xs text-slate-500 mt-1">Kèm audio phát âm &amp; IPA</p>
            </div>
          </Link>

          {/* Card 3: Đề thi thử */}
          <Link
            to="/admin/exams"
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-purple-400 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Đề thi TOEIC</span>
              <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl group-hover:bg-purple-600 group-hover:text-white transition">
                <FileQuestion className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl font-black text-slate-900 leading-none">
                {loading ? <Loader2 className="w-6 h-6 animate-spin text-purple-600" /> : stats.totalExams}
              </h3>
              <p className="text-xs text-slate-500 mt-1">Đề Full &amp; Mini test</p>
            </div>
          </Link>

          {/* Card 4: Bài nộp cần chấm */}
          <Link
            to="/admin/grades"
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-rose-400 hover:shadow-md transition group relative overflow-hidden"
          >
            {stats.pendingSubmissions > 0 && (
              <span className="absolute top-2 right-2 flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
              </span>
            )}
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Chờ chấm điểm</span>
              <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl group-hover:bg-rose-600 group-hover:text-white transition">
                <Award className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl font-black text-slate-900 leading-none">
                {loading ? <Loader2 className="w-6 h-6 animate-spin text-rose-600" /> : stats.pendingSubmissions}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                / {stats.totalSubmissions} tổng bài nộp
              </p>
            </div>
          </Link>

          {/* Card 5: Thông báo */}
          <Link
            to="/admin/notifications"
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-indigo-400 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Thông báo</span>
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl group-hover:bg-indigo-600 group-hover:text-white transition">
                <Bell className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl font-black text-slate-900 leading-none">
                {loading ? <Loader2 className="w-6 h-6 animate-spin text-indigo-600" /> : stats.totalNotifications}
              </h3>
              <p className="text-xs text-slate-500 mt-1">Lịch học &amp; thông báo hệ thống</p>
            </div>
          </Link>
        </div>

        {/* Biểu Đồ Thống Kê (Charts Section) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Biểu đồ 1: Phân bố cấp độ khóa học (Chiếm 2 cột) */}
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Phân bố Khóa học theo Cấp độ</h3>
                <p className="text-xs text-slate-500">Thống kê số lượng khóa học theo khung CEFR và bài thi chứng chỉ</p>
              </div>
              <div className="p-2 bg-slate-50 text-slate-500 rounded-lg">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={courseLevelData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="level" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#f8fafc' }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    formatter={(value) => [`${value} khóa học`, 'Số lượng']}
                  />
                  <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]}>
                    {courseLevelData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={LEVEL_COLORS[entry.level] || '#6366f1'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Biểu đồ 2: Tình trạng bài nộp Writing & Speaking */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Tiến độ Chấm bài nộp</h3>
                  <p className="text-xs text-slate-500">Tỷ lệ bài tập đã chấm và đang chờ</p>
                </div>
                <div className="p-2 bg-slate-50 text-slate-500 rounded-lg">
                  <Award className="w-4 h-4" />
                </div>
              </div>

              <div className="h-52 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={submissionStatusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {submissionStatusData.map((entry, index) => (
                        <Cell key={`pie-cell-${index}`} fill={entry.color || PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                      formatter={(val, name) => [`${val} bài`, name]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chú thích biểu đồ */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center space-x-2 text-slate-600">
                  <span className="w-3 h-3 rounded-full bg-amber-500"></span>
                  <span>Chờ chấm điểm</span>
                </span>
                <span className="font-bold text-slate-900">{stats.pendingSubmissions} bài</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center space-x-2 text-slate-600">
                  <span className="w-3 h-3 rounded-full bg-emerald-500"></span>
                  <span>Đã chấm hoàn tất</span>
                </span>
                <span className="font-bold text-slate-900">
                  {Math.max(0, stats.totalSubmissions - stats.pendingSubmissions)} bài
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 5 Phân Hệ Quản Lý Giáo Viên (Management Hub Grid) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Phân Hệ Quản Trị &amp; Giảng Dạy Trực Tiếp
            </h2>
            <span className="text-xs text-slate-400">Chọn module để chỉnh sửa nội dung</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Module 1: Quản lý Khóa học */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-blue-400 hover:shadow-md transition flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Quản lý Khóa học &amp; Bài học</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Thiết kế chương trình học, thêm sửa xóa bài giảng đa phương tiện (video bài giảng, audio, tài liệu đính kèm) và quản lý danh sách học viên ghi danh.
                </p>
              </div>

              <div className="pt-5 mt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  {stats.totalCourses} khóa học hiện có
                </span>
                <Link
                  to="/admin/courses"
                  className="inline-flex items-center space-x-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition"
                >
                  <span>Truy cập</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Module 2: Quản lý Từ vựng */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-amber-400 hover:shadow-md transition flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
                  <BookMarked className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Kho Từ Vựng &amp; Flashcard</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Quản lý từ vựng tiếng Anh, phiên âm IPA, thu âm audio bản ngữ, hình ảnh minh họa và hỗ trợ nhập xuất hàng loạt qua file Excel thông minh.
                </p>
              </div>

              <div className="pt-5 mt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  {stats.totalVocabs} từ vựng
                </span>
                <Link
                  to="/admin/vocabularies"
                  className="inline-flex items-center space-x-1.5 text-xs font-bold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 rounded-lg transition"
                >
                  <span>Truy cập</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Module 3: Quản lý Đề thi TOEIC */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-purple-400 hover:shadow-md transition flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                  <FileQuestion className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Ngân Hàng Đề Thi &amp; AI Generator</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Tạo đề thi thử TOEIC chuẩn format (Listening, Reading, Full Test), thiết lập thời gian làm bài, cấu hình trộn đề ngẫu nhiên và tích hợp AI sinh câu hỏi.
                </p>
              </div>

              <div className="pt-5 mt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  {stats.totalExams} bộ đề thi
                </span>
                <Link
                  to="/admin/exams"
                  className="inline-flex items-center space-x-1.5 text-xs font-bold text-purple-700 hover:text-purple-800 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-lg transition"
                >
                  <span>Truy cập</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Module 4: Quản lý Chấm điểm */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-emerald-400 hover:shadow-md transition flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <Award className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Không Gian Chấm Bài &amp; Cấp Chứng Chỉ</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Nghe file ghi âm Speaking, đọc bài luận Writing của học viên, chấm điểm theo các tiêu chí (Grammar, Vocab, Fluency), gửi nhận xét và cấp chứng chỉ hoàn thành.
                </p>
              </div>

              <div className="pt-5 mt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-rose-600">
                  {stats.pendingSubmissions} bài chờ chấm
                </span>
                <Link
                  to="/admin/grades"
                  className="inline-flex items-center space-x-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition"
                >
                  <span>Chấm bài ngay</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Module 5: Quản lý Thông báo */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-rose-400 hover:shadow-md transition flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                  <Bell className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Quản Trị Thông Báo &amp; Lịch Nhắc Học</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Phát thông báo broadcast toàn bộ hệ thống hoặc theo từng lớp học/khóa học, đồng thời cấu hình email tự động nhắc học viên ôn bài định kỳ.
                </p>
              </div>

              <div className="pt-5 mt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  {stats.totalNotifications} thông báo
                </span>
                <Link
                  to="/admin/notifications"
                  className="inline-flex items-center space-x-1.5 text-xs font-bold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-lg transition"
                >
                  <span>Truy cập</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Module 6: Quản lý Bài học chi tiết */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-cyan-400 hover:shadow-md transition flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center font-bold">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Theo Dõi Tiến Độ Học Viên</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Xem báo cáo chi tiết về tỷ lệ hoàn thành bài học, kết quả các bài thi thử TOEIC, thời gian học tập trung bình và các thảo luận cần giải đáp.
                </p>
              </div>

              <div className="pt-5 mt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  Xem kết quả học
                </span>
                <Link
                  to="/progress"
                  className="inline-flex items-center space-x-1.5 text-xs font-bold text-cyan-700 hover:text-cyan-800 bg-cyan-50 hover:bg-cyan-100 px-3 py-1.5 rounded-lg transition"
                >
                  <span>Xem tiến độ</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Danh Sách Bài Nộp Chờ Chấm Điểm Gần Đây */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Bài Tập Nộp Chờ Chấm Điểm Gần Đây</h3>
                <p className="text-xs text-slate-500">Các bài tập tự luận Writing &amp; bài nói Speaking học viên vừa gửi</p>
              </div>
            </div>

            <Link
              to="/admin/grades"
              className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
            >
              <span>Xem tất cả bài nộp</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            {recentPendingSubmissions.length > 0 ? (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Mã bài</th>
                    <th className="py-3 px-4">Kỹ năng</th>
                    <th className="py-3 px-4">Học viên</th>
                    <th className="py-3 px-4">Thời gian nộp</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentPendingSubmissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 font-semibold text-slate-800">#{sub.id}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                            sub.submission_type === 'writing'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                          }`}
                        >
                          {sub.submission_type === 'writing' ? (
                            <>
                              <PenTool className="w-3 h-3" />
                              <span>Writing</span>
                            </>
                          ) : (
                            <>
                              <Mic className="w-3 h-3" />
                              <span>Speaking</span>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{sub.username || `User #${sub.user_id}`}</div>
                        <div className="text-xs text-slate-400">{sub.email || ''}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {sub.created_at ? new Date(sub.created_at).toLocaleString('vi-VN') : 'Mới đây'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="w-3 h-3" />
                          <span>Chờ chấm</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Link
                          to="/admin/grades"
                          className="inline-flex items-center space-x-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition"
                        >
                          <span>Chấm ngay</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="text-center py-10 px-4 text-slate-500 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <p className="font-semibold text-slate-700 text-sm">Tuyệt vời! Hiện không còn bài nộp nào tồn đọng cần chấm.</p>
                <p className="text-xs text-slate-400">Tất cả bài tập tự luận và phát âm của học viên đã được chấm hoàn tất.</p>
              </div>
            )}
          </div>
        </div>

        {/* Khóa Học Quản Trị Gần Đây */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">Danh Mục Khóa Học Gần Đây</h3>
            <Link
              to="/admin/courses"
              className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
            >
              <span>Xem tất cả khóa học</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recentCourses.map((course) => (
              <div
                key={course.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between hover:border-blue-300 transition"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        course.level ? LEVEL_COLORS[course.level] || 'bg-slate-100 text-slate-700' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {course.level || 'Khác'}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        course.is_published
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {course.is_published ? 'Đã xuất bản' : 'Bản nháp'}
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm line-clamp-1">{course.title}</h4>
                  <p className="text-xs text-slate-500 line-clamp-2">{course.description || 'Chưa có mô tả'}</p>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">ID #{course.id}</span>
                  <Link
                    to={`/admin/courses/${course.id}/lessons`}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
                  >
                    <span>QL Bài học</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

export default AdminDashboardPage;
