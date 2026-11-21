import { Link } from 'react-router-dom';
import {
  User,
  Award,
  Clock,
  Flame,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  GraduationCap,
  FileQuestion,
  LayoutDashboard
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import useAuth from '../hooks/useAuth';

const DashboardPage = () => {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        {/* Welcome Banner */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-3xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden">
          <div className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center space-x-2 bg-white/20 px-3 py-1 rounded-full text-xs font-medium mb-3 backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Phân hệ Quản lý người dùng &amp; Khóa học</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Xin chào, {user?.username}! 👋
            </h1>
            <p className="mt-2 text-blue-100 text-sm sm:text-base leading-relaxed">
              Bạn đang đăng nhập vào hệ thống học tiếng Anh trực tuyến với vai trò{' '}
              <span className="font-semibold text-white uppercase tracking-wider">{user?.role}</span>.
            </p>

            {['Admin', 'Teacher'].includes(user?.role) && (
              <div className="pt-3">
                <Link
                  to="/admin"
                  className="inline-flex items-center space-x-2 px-4 py-2 bg-white text-indigo-700 hover:bg-indigo-50 font-bold rounded-xl text-sm shadow-md transition hover:scale-102"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Vào Bảng Điều Khiển Quản Trị (Admin Dashboard)</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>

          <div className="hidden lg:block absolute right-8 bottom-4 opacity-15">
            <GraduationCap className="w-48 h-48" />
          </div>
        </div>

        {/* User Stats / Profile Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
            <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
              <Flame className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Chuỗi Streak</p>
              <h3 className="text-xl font-bold text-slate-900 mt-0.5">0 ngày liên tiếp</h3>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Mục tiêu cấp độ</p>
              <h3 className="text-xl font-bold text-slate-900 mt-0.5">A1 Beginner</h3>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Mục tiêu học</p>
              <h3 className="text-xl font-bold text-slate-900 mt-0.5">30 phút / ngày</h3>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center space-x-4">
            <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
              <User className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Email tài khoản</p>
              <h3 className="text-sm font-semibold text-slate-900 mt-0.5 truncate max-w-[140px]" title={user?.email}>
                {user?.email}
              </h3>
            </div>
          </div>
        </div>

        {/* Study Modules Overview */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Tính năng sẵn sàng trải nghiệm</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Link
              to="/courses"
              className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-blue-300 hover:shadow-md transition duration-150 flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600 font-bold group-hover:bg-blue-600 group-hover:text-white transition">
                  01
                </div>
                <h3 className="font-bold text-slate-900 text-lg group-hover:text-blue-600 transition">
                  Khóa học &amp; Bài giảng
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Lộ trình học chuẩn hóa theo khung tham chiếu CEFR từ trình độ A1 đến C2 và luyện thi chứng chỉ.
                </p>
              </div>
              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center text-sm font-semibold text-blue-600">
                <span>Khám phá ngay</span>
                <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition" />
              </div>
            </Link>

            <Link
              to="/my-courses"
              className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-emerald-300 hover:shadow-md transition duration-150 flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 font-bold group-hover:bg-emerald-600 group-hover:text-white transition">
                  02
                </div>
                <h3 className="font-bold text-slate-900 text-lg group-hover:text-emerald-600 transition">
                  Khóa học của tôi
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Theo dõi tiến độ hoàn thành các khóa học đã ghi danh và tiếp tục học tập bất cứ lúc nào.
                </p>
              </div>
              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center text-sm font-semibold text-emerald-600">
                <span>Vào học ngay</span>
                <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition" />
              </div>
            </Link>

            <Link
              to="/flashcards"
              className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-amber-300 hover:shadow-md transition duration-150 flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 font-bold group-hover:bg-amber-600 group-hover:text-white transition">
                  03
                </div>
                <h3 className="font-bold text-slate-900 text-lg group-hover:text-amber-600 transition">
                  Từ vựng &amp; Flashcard
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Học từ vựng qua thẻ ghi nhớ Flashcard 3D, phát âm chuẩn IPA và thuật toán lặp lại ngắt quãng.
                </p>
              </div>
              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center text-sm font-semibold text-amber-600">
                <span>Luyện thẻ nhớ</span>
                <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition" />
              </div>
            </Link>

            <Link
              to="/exams"
              className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs hover:border-indigo-300 hover:shadow-md transition duration-150 flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold group-hover:bg-indigo-600 group-hover:text-white transition">
                  <FileQuestion className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900 text-lg group-hover:text-indigo-600 transition">
                  Đề thi &amp; Kiểm tra năng lực
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Kiểm tra trình độ đầu vào xếp lớp CEFR hoặc luyện giải đề thi thử TOEIC bấm giờ chấm điểm tự động.
                </p>
              </div>
              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center text-sm font-semibold text-indigo-600">
                <span>Vào phòng thi</span>
                <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition" />
              </div>
            </Link>
          </div>
        </div>

        {/* System Architecture Badge */}
        <div className="p-4 bg-slate-100/70 border border-slate-200 rounded-xl flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Trạng thái kết nối: Phân hệ Khóa học (WBS 3.0) &amp; Quản lý người dùng đã kích hoạt</span>
          </div>
          <span className="font-mono">User ID: #{user?.id}</span>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default DashboardPage;
