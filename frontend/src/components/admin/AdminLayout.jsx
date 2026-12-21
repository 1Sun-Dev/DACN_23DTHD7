import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BookOpen, Menu, X, Home, User, LogOut, ChevronDown } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import NotificationBell from '../NotificationBell';
import getFullMediaUrl from '../../utils/mediaUtils';
import AdminLayoutContext from '../../context/adminLayoutContext';
import { navForRole, titleForPath } from './adminNav';

const ROLE_LABEL = { Admin: 'Quản trị viên', Teacher: 'Giáo viên' };
const COLLAPSE_KEY = 'adminSidebarCollapsed';

const Avatar = ({ user, size = 'w-9 h-9' }) =>
  user?.avatar_url ? (
    <img src={getFullMediaUrl(user.avatar_url)} alt="" className={`${size} rounded-full object-cover border border-slate-200`} />
  ) : (
    <div className={`${size} rounded-full bg-indigo-600 text-white flex items-center justify-center text-sm font-bold`}>
      {(user?.full_name || user?.username || 'U').charAt(0).toUpperCase()}
    </div>
  );

/** Danh sách mục menu; collapsed = chỉ hiện biểu tượng (desktop) */
const SidebarNav = ({ role, collapsed, onNavigate }) => (
  <nav className="flex-1 overflow-y-auto overscroll-contain py-4">
    {navForRole(role).map((group) => (
      <div key={group.title || 'main'} className="mb-4">
        {group.title && !collapsed && (
          <p className="px-6 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.title}</p>
        )}
        {group.title && collapsed && <div className="mx-4 mb-2 border-t border-slate-700" />}
        {group.items.map(({ to, label, icon: Icon, exact }) => (
          <NavLink
            key={to}
            to={to}
            end={exact}
            onClick={onNavigate}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 py-2.5 text-sm transition border-l-4 ${collapsed ? 'justify-center px-0' : 'px-5'} ${
                isActive
                  ? 'border-sky-400 bg-slate-700/60 text-white font-medium'
                  : 'border-transparent text-slate-300 hover:bg-slate-700/40 hover:text-white'
              }`
            }
          >
            <Icon className="w-[18px] h-[18px] shrink-0" />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </div>
    ))}
  </nav>
);

/**
 * Khung trang làm việc cho Admin & Giáo viên: sidebar tối bên trái + thanh trên cùng.
 * Desktop: nút ☰ thu gọn sidebar thành cột biểu tượng (nhớ lựa chọn). Màn hình nhỏ: sidebar trượt ra.
 */
const AdminLayout = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const title = titleForPath(location.pathname);

  useEffect(() => {
    document.title = `${title} · English Learn`;
  }, [title]);

  // Đóng menu tài khoản khi bấm ra ngoài
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  // Khóa cuộn trang khi sidebar trượt đang mở trên điện thoại
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const toggleSidebar = () => {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setCollapsed((c) => {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
        return !c;
      });
    } else {
      setMobileOpen((o) => !o);
    }
  };

  const handleLogout = () => {
    logout();
    toast.success('Đã đăng xuất thành công');
    navigate('/login');
  };

  const brand = (compact) => (
    <Link to="/admin" className="flex items-center gap-2.5 min-w-0" onClick={() => setMobileOpen(false)}>
      <div className="p-2 bg-gradient-to-tr from-sky-500 to-indigo-600 text-white rounded-lg shrink-0">
        <BookOpen className="w-5 h-5" />
      </div>
      {!compact && <span className="font-extrabold text-white text-lg tracking-tight whitespace-nowrap">English Learn</span>}
    </Link>
  );

  return (
    <AdminLayoutContext.Provider value>
      <div className="min-h-screen bg-slate-100">
        {/* Sidebar desktop */}
        <aside
          className={`hidden lg:flex fixed inset-y-0 left-0 z-30 flex-col bg-slate-800 transition-[width] duration-200 ${
            collapsed ? 'w-16' : 'w-64'
          }`}
        >
          <div className={`h-16 flex items-center border-b border-slate-700 ${collapsed ? 'justify-center' : 'px-5'}`}>
            {brand(collapsed)}
          </div>
          <SidebarNav role={user?.role} collapsed={collapsed} />
          <Link
            to="/"
            title={collapsed ? 'Về trang học' : undefined}
            className={`flex items-center gap-3 py-3 border-t border-slate-700 text-sm text-slate-300 hover:text-white hover:bg-slate-700/40 ${
              collapsed ? 'justify-center' : 'px-6'
            }`}
          >
            <Home className="w-[18px] h-[18px]" />
            {!collapsed && <span>Về trang học</span>}
          </Link>
        </aside>

        {/* Sidebar trượt trên màn hình nhỏ */}
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-40">
            <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
            <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-slate-800 shadow-xl">
              <div className="h-16 flex items-center justify-between px-5 border-b border-slate-700">
                {brand(false)}
                <button type="button" onClick={() => setMobileOpen(false)} className="p-1.5 text-slate-300 hover:text-white" aria-label="Đóng menu">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <SidebarNav role={user?.role} collapsed={false} onNavigate={() => setMobileOpen(false)} />
              <Link to="/" className="flex items-center gap-3 px-6 py-3 border-t border-slate-700 text-sm text-slate-300 hover:text-white">
                <Home className="w-[18px] h-[18px]" /> Về trang học
              </Link>
            </aside>
          </div>
        )}

        <div className={`transition-[padding] duration-200 ${collapsed ? 'lg:pl-16' : 'lg:pl-64'}`}>
          {/* Thanh trên cùng */}
          <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 flex items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Thu gọn / mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="flex-1 min-w-0 truncate text-base sm:text-lg font-semibold text-slate-800">{title}</h1>

            <NotificationBell />

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-slate-100"
                aria-haspopup="true"
                aria-expanded={menuOpen}
              >
                <Avatar user={user} />
                <span className="hidden sm:block text-left">
                  <span className="block text-sm font-semibold text-slate-800 leading-tight max-w-[10rem] truncate">
                    {user?.full_name || user?.username}
                  </span>
                  <span className="block text-[11px] text-slate-500">{ROLE_LABEL[user?.role] || user?.role}</span>
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-50">
                  <Link to="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
                    <User className="w-4 h-4" /> Hồ sơ cá nhân
                  </Link>
                  <Link to="/" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
                    <Home className="w-4 h-4" /> Về trang học
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 border-t border-slate-100 mt-1"
                  >
                    <LogOut className="w-4 h-4" /> Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </header>

          <div className="admin-content">{children}</div>
        </div>
      </div>
    </AdminLayoutContext.Provider>
  );
};

export default AdminLayout;
