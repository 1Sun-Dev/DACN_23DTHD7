import { Link, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BookOpen, LogOut, LogIn, UserPlus, Settings, BookMarked, Home, Sparkles, FileQuestion, PenTool, TrendingUp, Award, Bell } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import NotificationBell from './NotificationBell';

const Navbar = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    toast.success('Đã đăng xuất thành công');
    navigate('/login');
  };

  const isActive = (path) => {
    return location.pathname === path
      ? 'text-blue-600 bg-blue-50 font-semibold'
      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium';
  };

  const isTeacherOrAdmin = user && ['Admin', 'Teacher'].includes(user.role);

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <div className="flex items-center space-x-8">
          <Link to="/" className="flex items-center space-x-2.5">
            <div className="p-2 bg-blue-600 text-white rounded-xl shadow-xs">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-lg leading-none">English Learn</span>
              <span className="hidden sm:inline-block ml-2 text-xs bg-blue-100 text-blue-700 font-medium px-2 py-0.5 rounded-full">
                Platform
              </span>
            </div>
          </Link>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center space-x-1">
            <Link
              to="/"
              className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/')}`}
            >
              <Home className="w-4 h-4" />
              <span>Trang chủ</span>
            </Link>

            <Link
              to="/courses"
              className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/courses')}`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Khóa học</span>
            </Link>

            <Link
              to="/vocabularies"
              className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/vocabularies')}`}
            >
              <BookMarked className="w-4 h-4" />
              <span>Từ vựng</span>
            </Link>

            <Link
              to="/flashcards"
              className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/flashcards')}`}
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Flashcard</span>
            </Link>

            <Link
              to="/exams"
              className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/exams')}`}
            >
              <FileQuestion className="w-4 h-4 text-indigo-500" />
              <span>Đề thi thử</span>
            </Link>

            {isAuthenticated && (
              <>
                <Link
                  to="/my-courses"
                  className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/my-courses')}`}
                >
                  <BookMarked className="w-4 h-4" />
                  <span>Khóa học của tôi</span>
                </Link>
                <Link
                  to="/submissions"
                  className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/submissions')}`}
                >
                  <PenTool className="w-4 h-4 text-emerald-500" />
                  <span>{isTeacherOrAdmin ? 'Chấm bài & Bài nộp' : 'Bài nộp của tôi'}</span>
                </Link>
                <Link
                  to="/progress"
                  className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/progress')}`}
                >
                  <TrendingUp className="w-4 h-4 text-purple-500" />
                  <span>Tiến độ & Điểm</span>
                </Link>
              </>
            )}

            {isTeacherOrAdmin && (
              <>
                <Link
                  to="/admin/courses"
                  className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/admin/courses')}`}
                >
                  <Settings className="w-4 h-4" />
                  <span>QL Khóa học</span>
                </Link>
                <Link
                  to="/admin/vocabularies"
                  className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/admin/vocabularies')}`}
                >
                  <Settings className="w-4 h-4" />
                  <span>QL Từ vựng</span>
                </Link>
                <Link
                  to="/admin/exams"
                  className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/admin/exams')}`}
                >
                  <Settings className="w-4 h-4" />
                  <span>QL Đề thi</span>
                </Link>
                <Link
                  to="/admin/grades"
                  className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/admin/grades')}`}
                >
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>QL Chấm điểm</span>
                </Link>
                <Link
                  to="/admin/notifications"
                  className={`px-3 py-1.5 rounded-lg text-sm flex items-center space-x-1.5 transition ${isActive('/admin/notifications')}`}
                >
                  <Bell className="w-4 h-4 text-purple-600" />
                  <span>QL Thông báo</span>
                </Link>
              </>
            )}
          </nav>
        </div>

        {/* User Actions */}
        <div className="flex items-center space-x-3">
          {isAuthenticated ? (
            <div className="flex items-center space-x-3">
              <NotificationBell />
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 font-semibold text-sm">
                  {user?.username ? user.username.charAt(0).toUpperCase() : 'U'}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-sm font-semibold text-slate-800 leading-none">
                    {user?.username}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">{user?.role}</div>
                </div>
              </div>

              <button
                onClick={handleLogout}
                title="Đăng xuất"
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition duration-150 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <Link
                to="/login"
                className="inline-flex items-center space-x-1 px-3 py-1.5 text-sm font-medium text-slate-700 hover:text-blue-600 rounded-lg hover:bg-slate-100 transition"
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng nhập</span>
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center space-x-1 px-3.5 py-1.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition"
              >
                <UserPlus className="w-4 h-4" />
                <span>Đăng ký</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
