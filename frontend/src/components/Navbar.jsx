import { useState, useRef, useEffect, useContext } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  BookOpen,
  LogOut,
  LogIn,
  UserPlus,
  BookMarked,
  Home,
  Sparkles,
  FileQuestion,
  PenTool,
  TrendingUp,
  LayoutDashboard,
  ChevronDown,
  Menu,
  X,
  ShieldCheck,
  GraduationCap,
  UserCheck,
  User
} from 'lucide-react';
import useAuth from '../hooks/useAuth';
import NotificationBell from './NotificationBell';
import AdminLayoutContext from '../context/adminLayoutContext';
import getFullMediaUrl from '../utils/mediaUtils';

const Navbar = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const insideAdminLayout = useContext(AdminLayoutContext);
  const navigate = useNavigate();
  const location = useLocation();

  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const menuTimeoutRef = useRef(null);
  const avatarDropdownRef = useRef(null);

  const handleLogout = () => {
    logout();
    setIsAvatarMenuOpen(false);
    setIsMobileMenuOpen(false);
    toast.success('Đã đăng xuất thành công');
    navigate('/login');
  };

  // Nhấn vào logo thì load lại trang home
  const handleLogoClick = (e) => {
    e.preventDefault();
    if (location.pathname === '/') {
      window.location.reload();
    } else {
      window.location.href = '/';
    }
  };

  // Xử lý hover mở/đóng menu avatar mượt mà với delay chống chớp nháy
  const handleMouseEnter = () => {
    if (menuTimeoutRef.current) {
      clearTimeout(menuTimeoutRef.current);
    }
    setIsAvatarMenuOpen(true);
  };

  const handleMouseLeave = () => {
    menuTimeoutRef.current = setTimeout(() => {
      setIsAvatarMenuOpen(false);
    }, 200);
  };

  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (avatarDropdownRef.current && !avatarDropdownRef.current.contains(event.target)) {
        setIsAvatarMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (menuTimeoutRef.current) {
        clearTimeout(menuTimeoutRef.current);
      }
    };
  }, []);

  // Khi menu đang mở: khóa cuộn trang, lăn chuột chỉ cuộn trong menu (trang phía sau đứng yên).
  // Bù độ rộng thanh cuộn để nội dung không bị xô sang phải.
  const isAnyMenuOpen = isAvatarMenuOpen || isMobileMenuOpen;
  useEffect(() => {
    if (!isAnyMenuOpen) return undefined;
    const { body, documentElement } = document;
    const scrollbarWidth = window.innerWidth - documentElement.clientWidth;
    const prev = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
    return () => {
      body.style.overflow = prev.overflow;
      body.style.paddingRight = prev.paddingRight;
    };
  }, [isAnyMenuOpen]);

  // Tự động đóng menu khi chuyển route
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setIsAvatarMenuOpen(false);
    setIsMobileMenuOpen(false);
  }

  const isActive = (path) => {
    return location.pathname === path
      ? 'text-blue-600 bg-blue-50 font-semibold'
      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium';
  };

  const isTeacherOrAdmin = user && ['Admin', 'Teacher'].includes(user.role);

  // Trong trang làm việc đã có sidebar + thanh trên cùng riêng
  if (insideAdminLayout) return null;

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-40 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo - Nhấn vào sẽ tải lại trang chủ */}
        <div className="flex items-center space-x-6 min-w-0">
          <a
            href="/"
            onClick={handleLogoClick}
            className="flex items-center space-x-2.5 group cursor-pointer select-none"
            title="Nhấn để tải lại Trang chủ"
          >
            <div className="p-2 bg-gradient-to-tr from-blue-700 to-indigo-600 text-white rounded-xl shadow-xs group-hover:scale-105 transition-transform duration-200">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 text-base sm:text-xl tracking-tight leading-none whitespace-nowrap group-hover:text-blue-600 transition-colors">
                English Learn
              </span>
              <span className="hidden sm:inline-block ml-2 text-[11px] bg-blue-100 text-blue-700 font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider">
                Platform
              </span>
            </div>
          </a>

          {/* Navigation Links Chính - Khám phá chung (Đảm bảo chữ thẳng hàng, không ngắt dòng) */}
          <nav className="hidden lg:flex items-center space-x-1 xl:space-x-1.5">
            <Link
              to="/"
              className={`whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-all duration-150 ${isActive('/')}`}
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Trang chủ</span>
            </Link>

            <Link
              to="/courses"
              className={`whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-all duration-150 ${isActive('/courses')}`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Khóa học</span>
            </Link>

            <Link
              to="/vocabularies"
              className={`whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-all duration-150 ${isActive('/vocabularies')}`}
            >
              <BookMarked className="w-4 h-4 shrink-0" />
              <span>Từ vựng</span>
            </Link>

            <Link
              to="/flashcards"
              className={`whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-all duration-150 ${isActive('/flashcards')}`}
            >
              <Sparkles className="w-4 h-4 shrink-0 text-amber-500" />
              <span>Flashcard</span>
            </Link>

            <Link
              to="/exams"
              className={`whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-all duration-150 ${isActive('/exams')}`}
            >
              <FileQuestion className="w-4 h-4 shrink-0 text-indigo-500" />
              <span>Đề thi thử</span>
            </Link>
          </nav>
        </div>

        {/* User Actions & Avatar Menu */}
        <div className="flex items-center space-x-3">
          {isAuthenticated ? (
            <div className="flex items-center space-x-3">
              {/* Chuông thông báo */}
              <NotificationBell />

              {/* Avatar Dropdown Container - Hover hoặc Click mở menu chức năng */}
              <div
                ref={avatarDropdownRef}
                className="relative"
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
              >
                <div className="flex items-center p-1 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-slate-50 transition duration-150">
                  {/* Link dẫn tới Hồ sơ cá nhân khi click vào Avatar hoặc Tên người dùng */}
                  <Link
                    to="/profile"
                    className="flex items-center space-x-2 px-1 py-0.5 rounded-lg hover:opacity-90 transition cursor-pointer select-none"
                    title="Xem trang Hồ sơ cá nhân"
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-xs overflow-hidden shrink-0 border border-slate-100">
                      {user?.avatar_url ? (
                        <img
                          src={getFullMediaUrl(user.avatar_url)}
                          alt={user?.full_name || user?.username || 'User'}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      ) : (
                        <span>
                          {user?.full_name
                            ? user.full_name.charAt(0).toUpperCase()
                            : user?.username
                            ? user.username.charAt(0).toUpperCase()
                            : 'U'}
                        </span>
                      )}
                    </div>
                    <div className="hidden sm:block text-left pr-1">
                      <div className="text-sm font-semibold text-slate-800 leading-tight hover:text-blue-600 transition-colors whitespace-nowrap">
                        {user?.full_name || user?.username}
                      </div>
                      <div className="text-[11px] font-medium text-slate-400 mt-0.5 whitespace-nowrap">
                        {user?.role === 'Admin' ? 'Quản trị viên' : user?.role === 'Teacher' ? 'Giáo viên' : 'Học viên'}
                      </div>
                    </div>
                  </Link>

                  {/* Nút Chevron toggle Dropdown Menu */}
                  <button
                    type="button"
                    onClick={() => setIsAvatarMenuOpen(!isAvatarMenuOpen)}
                    aria-expanded={isAvatarMenuOpen}
                    aria-haspopup="true"
                    className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-slate-100 transition cursor-pointer focus:outline-none"
                    title="Mở menu quản lý"
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        isAvatarMenuOpen ? 'rotate-180 text-blue-600' : ''
                      }`}
                    />
                  </button>
                </div>

                {/* Dropdown Menu Popup */}
                {isAvatarMenuOpen && (
                  <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in zoom-in-95 duration-150 origin-top-right">
                    {/* Header thông tin người dùng - Click dẫn tới Hồ sơ cá nhân */}
                    <Link
                      to="/profile"
                      onClick={() => setIsAvatarMenuOpen(false)}
                      className="px-4 py-3 border-b border-slate-100 flex items-center space-x-3 hover:bg-blue-50/60 transition duration-150 cursor-pointer group"
                      title="Chuyển tới Trang Hồ sơ cá nhân"
                    >
                      <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-base shadow-xs overflow-hidden shrink-0 border border-slate-100">
                        {user?.avatar_url ? (
                          <img
                            src={getFullMediaUrl(user.avatar_url)}
                            alt={user?.full_name || user?.username || 'User'}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <span>
                            {user?.full_name
                              ? user.full_name.charAt(0).toUpperCase()
                              : user?.username
                              ? user.username.charAt(0).toUpperCase()
                              : 'U'}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                          {user?.full_name || user?.username}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                        <div className="mt-1">
                          {user?.role === 'Admin' && (
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-rose-50 text-rose-700 text-[10px] font-semibold rounded-full border border-rose-200">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Quản trị viên</span>
                            </span>
                          )}
                          {user?.role === 'Teacher' && (
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-blue-50 text-blue-700 text-[10px] font-semibold rounded-full border border-blue-200">
                              <GraduationCap className="w-3 h-3" />
                              <span>Giáo viên</span>
                            </span>
                          )}
                          {(user?.role === 'Student' || user?.role === 'Learner') && (
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-semibold rounded-full border border-emerald-200">
                              <UserCheck className="w-3 h-3" />
                              <span>Học viên</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>

                    {/* Admin / Giáo viên: mọi chức năng quản lý nằm ở trang làm việc (sidebar) */}
                    {isTeacherOrAdmin && (
                      <div className="py-2 border-b border-slate-100">
                        <Link
                          to="/admin"
                          onClick={() => setIsAvatarMenuOpen(false)}
                          className="flex items-center px-4 py-2 text-sm text-slate-700 hover:bg-indigo-50/70 hover:text-indigo-600 transition group"
                        >
                          <div className="p-1.5 bg-indigo-100/70 text-indigo-600 rounded-lg mr-3 group-hover:bg-indigo-600 group-hover:text-white transition">
                            <LayoutDashboard className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-semibold block leading-tight">Vào trang làm việc</span>
                            <span className="text-[11px] text-slate-400">
                              {user?.role === 'Admin' ? 'Quản trị hệ thống' : 'Giảng dạy & chấm bài'}
                            </span>
                          </div>
                        </Link>
                      </div>
                    )}

                    {/* LỐI TẮT HỌC VIÊN */}
                    <div className="py-2 border-b border-slate-100">
                      <div className="px-4 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Học tập &amp; Cá nhân
                      </div>
                      <Link
                        to="/profile"
                        onClick={() => setIsAvatarMenuOpen(false)}
                        className="flex items-center px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition"
                      >
                        <User className="w-4 h-4 mr-3 text-slate-400" />
                        <span>Hồ sơ &amp; Mục tiêu</span>
                      </Link>
                      <Link
                        to="/my-courses"
                        onClick={() => setIsAvatarMenuOpen(false)}
                        className="flex items-center px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition"
                      >
                        <BookMarked className="w-4 h-4 mr-3 text-slate-400" />
                        <span>Khóa học của tôi</span>
                      </Link>
                      <Link
                        to="/submissions"
                        onClick={() => setIsAvatarMenuOpen(false)}
                        className="flex items-center px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition"
                      >
                        <PenTool className="w-4 h-4 mr-3 text-slate-400" />
                        <span>Bài nộp bài tập</span>
                      </Link>
                      <Link
                        to="/progress"
                        onClick={() => setIsAvatarMenuOpen(false)}
                        className="flex items-center px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition"
                      >
                        <TrendingUp className="w-4 h-4 mr-3 text-slate-400" />
                        <span>Tiến độ &amp; Chứng nhận</span>
                      </Link>
                    </div>

                    {/* Nút Đăng xuất */}
                    <div className="pt-1">
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 font-medium transition cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 mr-3 text-rose-500" />
                        <span>Đăng xuất tài khoản</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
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

          {/* Mobile Menu Toggle Button */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
            aria-label="Toggle menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer (Hỗ trợ khi thu nhỏ hoặc zoom màn hình lên 150-200%) */}
      {isMobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-5 space-y-2 shadow-lg animate-in slide-in-from-top-2 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain">
          <Link
            to="/"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`px-3 py-2 rounded-lg text-sm flex items-center space-x-2 ${isActive('/')}`}
          >
            <Home className="w-4 h-4" />
            <span>Trang chủ</span>
          </Link>
          <Link
            to="/courses"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`px-3 py-2 rounded-lg text-sm flex items-center space-x-2 ${isActive('/courses')}`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Khóa học</span>
          </Link>
          <Link
            to="/vocabularies"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`px-3 py-2 rounded-lg text-sm flex items-center space-x-2 ${isActive('/vocabularies')}`}
          >
            <BookMarked className="w-4 h-4" />
            <span>Từ vựng</span>
          </Link>
          <Link
            to="/flashcards"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`px-3 py-2 rounded-lg text-sm flex items-center space-x-2 ${isActive('/flashcards')}`}
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Flashcard</span>
          </Link>
          <Link
            to="/exams"
            onClick={() => setIsMobileMenuOpen(false)}
            className={`px-3 py-2 rounded-lg text-sm flex items-center space-x-2 ${isActive('/exams')}`}
          >
            <FileQuestion className="w-4 h-4 text-indigo-500" />
            <span>Đề thi thử</span>
          </Link>

          {isAuthenticated && (
            <>
              <div className="border-t border-slate-100 my-2 pt-2">
                <p className="px-3 text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Khu vực học viên
                </p>
                <Link
                  to="/profile"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`px-3 py-2 rounded-lg text-sm flex items-center space-x-2 ${isActive('/profile')}`}
                >
                  <User className="w-4 h-4 text-blue-600" />
                  <span>Hồ sơ &amp; Mục tiêu cá nhân</span>
                </Link>
                <Link
                  to="/my-courses"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`px-3 py-2 rounded-lg text-sm flex items-center space-x-2 ${isActive('/my-courses')}`}
                >
                  <BookMarked className="w-4 h-4" />
                  <span>Khóa học của tôi</span>
                </Link>
                <Link
                  to="/submissions"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`px-3 py-2 rounded-lg text-sm flex items-center space-x-2 ${isActive('/submissions')}`}
                >
                  <PenTool className="w-4 h-4 text-emerald-500" />
                  <span>{isTeacherOrAdmin ? 'Chấm bài & Bài nộp' : 'Bài nộp của tôi'}</span>
                </Link>
                <Link
                  to="/progress"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`px-3 py-2 rounded-lg text-sm flex items-center space-x-2 ${isActive('/progress')}`}
                >
                  <TrendingUp className="w-4 h-4 text-purple-500" />
                  <span>Tiến độ &amp; Điểm</span>
                </Link>
              </div>

              {isTeacherOrAdmin && (
                <div className="border-t border-slate-100 my-2 pt-2">
                  <Link
                    to="/admin"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="px-3 py-2 rounded-lg text-sm flex items-center space-x-2 text-indigo-600 bg-indigo-50 font-semibold"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    <span>Vào trang làm việc</span>
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </header>
  );
};

export default Navbar;
