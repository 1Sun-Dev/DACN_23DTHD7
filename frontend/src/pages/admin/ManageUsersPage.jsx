import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Users,
  Search,
  Lock,
  Unlock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  GraduationCap,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  X,
  Eye
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import useAuth from '../../hooks/useAuth';
import adminUserApi from '../../services/adminUserApi';
import getFullMediaUrl from '../../utils/mediaUtils';

const ROLES = [
  { value: 'Admin', label: 'Quản trị viên', icon: ShieldCheck, className: 'bg-rose-50 text-rose-700 border-rose-200' },
  { value: 'Teacher', label: 'Giáo viên', icon: GraduationCap, className: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'Learner', label: 'Học viên', icon: UserCheck, className: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
];
const ROLE_LABEL = Object.fromEntries(ROLES.map((r) => [r.value, r.label]));
const PAGE_SIZE = 15;

const formatDate = (value) => (value ? new Date(value).toLocaleDateString('vi-VN') : '—');

const Avatar = ({ user }) =>
  user.avatar_url ? (
    <img src={getFullMediaUrl(user.avatar_url)} alt="" className="shrink-0 w-9 h-9 rounded-full object-cover border border-slate-200" />
  ) : (
    <div className="shrink-0 w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-sm font-semibold">
      {(user.full_name || user.username || '?').charAt(0).toUpperCase()}
    </div>
  );

const StatusBadge = ({ active }) =>
  active ? (
    <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
      Đang hoạt động
    </span>
  ) : (
    <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
      Đã khóa
    </span>
  );

const RoleSelect = ({ user, isMe, onChange }) => (
  <select
    value={user.role}
    disabled={isMe}
    title={isMe ? 'Không thể tự đổi vai trò của chính mình' : 'Đổi vai trò'}
    onChange={(e) => onChange(e.target.value)}
    className={`px-2 py-1 rounded-lg border text-xs font-medium ${
      ROLES.find((r) => r.value === user.role)?.className || ''
    } disabled:cursor-not-allowed`}
    aria-label={`Vai trò của ${user.username}`}
  >
    {ROLES.map((r) => (
      <option key={r.value} value={r.value}>
        {r.label}
      </option>
    ))}
  </select>
);

const RowActions = ({ user, isMe, onDetail, onLock, onUnlock }) => (
  <div className="flex justify-end gap-2">
    <button
      type="button"
      onClick={onDetail}
      className="whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50"
    >
      <Eye className="w-3.5 h-3.5" /> Chi tiết
    </button>
    {user.is_active ? (
      <button
        type="button"
        disabled={isMe}
        title={isMe ? 'Không thể tự khóa tài khoản của chính mình' : undefined}
        onClick={onLock}
        className="whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs text-rose-700 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Lock className="w-3.5 h-3.5" /> Khóa
      </button>
    ) : (
      <button
        type="button"
        onClick={onUnlock}
        className="whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 text-xs text-emerald-700 hover:bg-emerald-50"
      >
        <Unlock className="w-3.5 h-3.5" /> Mở khóa
      </button>
    )}
  </div>
);

const AccountName = ({ user, isMe }) => (
  <div className="min-w-0">
    <p className="font-medium text-slate-900 truncate">
      {user.full_name || user.username}
      {isMe && <span className="ml-2 text-xs font-normal text-indigo-600">(bạn)</span>}
    </p>
    <p className="text-xs text-slate-500 truncate">
      {user.email}
      {user.has_google && ' · Google'}
    </p>
    <CourseCount user={user} />
  </div>
);

/** "Đang học 2 khóa" / "Phụ trách 3 khóa" dưới tên tài khoản */
const CourseCount = ({ user }) => {
  const teaching = user.role === 'Teacher';
  const n = teaching ? user.teaching_count : user.enrolled_count;
  if (n === undefined || user.role === 'Admin') return null;
  return (
    <p className={`text-xs truncate ${n > 0 ? 'text-slate-600' : 'text-slate-400'}`}>
      {teaching
        ? n > 0 ? `Phụ trách ${n} khóa học` : 'Chưa phụ trách khóa nào'
        : n > 0 ? `Đang học ${n} khóa học` : 'Chưa ghi danh khóa nào'}
    </p>
  );
};

/** Danh sách khóa học trong ô chi tiết tài khoản */
const CourseSection = ({ title, empty, courses, renderMeta }) => (
  <>
    <h4 className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">
      {title} ({courses.length})
    </h4>
    {courses.length === 0 ? (
      <p className="mt-2 text-sm text-slate-400">{empty}</p>
    ) : (
      <ul className="mt-2 space-y-2">
        {courses.map((c) => (
          <li key={c.id} className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-start justify-between gap-2">
              <Link
                to={`/admin/courses/${c.id}/lessons`}
                className="text-sm font-medium text-slate-900 hover:text-blue-600 line-clamp-2"
              >
                {c.title}
              </Link>
              <span className="shrink-0 text-xs font-semibold text-slate-500 bg-slate-100 rounded-md px-1.5 py-0.5">
                {c.level}
              </span>
            </div>
            {renderMeta(c)}
          </li>
        ))}
      </ul>
    )}
  </>
);

const progressMeta = (c) => {
  const pct = Math.round(Number(c.progress_percentage) || 0);
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs text-slate-500">
        <span>Ghi danh {formatDate(c.enrolled_at)}</span>
        <span className="font-semibold text-slate-700">{pct}%</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
};

const teachingMeta = (c) => (
  <p className="mt-1 text-xs text-slate-500">
    {c.assignment === 'owner' ? 'Người tạo khóa' : 'Được phân công'} · {c.total_lessons} bài giảng ·{' '}
    {c.total_learners} học viên
    {!c.is_published && ' · Bản nháp'}
  </p>
);

/** Hộp xác nhận trước khi đổi vai trò / khóa / mở khóa */
const ConfirmDialog = ({ action, onCancel, onConfirm, busy }) => {
  if (!action) return null;
  const { user, type, role } = action;
  const title =
    type === 'role' ? 'Đổi vai trò' : type === 'lock' ? 'Khóa tài khoản' : 'Mở khóa tài khoản';
  const body =
    type === 'role'
      ? `Đổi vai trò của ${user.username} từ ${ROLE_LABEL[user.role]} thành ${ROLE_LABEL[role]}? Quyền mới có hiệu lực ngay.`
      : type === 'lock'
        ? `Khóa ${user.username}? Người này bị đăng xuất ngay và không đăng nhập lại được cho tới khi được mở khóa. Dữ liệu học tập vẫn được giữ nguyên.`
        : `Mở khóa ${user.username}? Người này đăng nhập lại được ngay.`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm text-slate-600">{body}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className="px-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50">
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`px-4 py-2 rounded-lg text-sm font-medium text-white inline-flex items-center gap-2 ${
              type === 'lock' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-indigo-600 hover:bg-indigo-700'
            } disabled:opacity-60`}
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Xác nhận
          </button>
        </div>
      </div>
    </div>
  );
};

/** Bảng chi tiết 1 tài khoản (thông tin + số liệu hoạt động) */
const UserDetail = ({ userId, onClose }) => {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;
    adminUserApi
      .getUser(userId)
      .then((res) => isMounted && setDetail(res.data))
      .catch((err) => isMounted && setError(err?.message || 'Không tải được tài khoản'));
    return () => {
      isMounted = false;
    };
  }, [userId]);

  const rows = detail
    ? [
        ['Email', detail.email],
        ['Họ tên', detail.full_name || '—'],
        ['Điện thoại', detail.phone || '—'],
        ['Đăng nhập Google', detail.has_google ? 'Đã liên kết' : 'Chưa liên kết'],
        ['Ngày tạo', formatDate(detail.created_at)],
        ['Cập nhật', formatDate(detail.updated_at)]
      ]
    : [];
  const activity = detail?.activity || {};

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside className="h-full w-full max-w-sm overflow-y-auto overscroll-contain bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">Chi tiết tài khoản</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100" aria-label="Đóng">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>
        {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
        {!detail && !error && <Loader2 className="mt-6 w-5 h-5 animate-spin text-slate-400" />}
        {detail && (
          <>
            <div className="mt-5 flex items-center gap-3">
              <Avatar user={detail} />
              <div>
                <p className="font-medium text-slate-900">{detail.username}</p>
                <p className="text-xs text-slate-500">
                  {ROLE_LABEL[detail.role]} · {detail.is_active ? 'Đang hoạt động' : 'Đã khóa'}
                </p>
              </div>
            </div>
            <dl className="mt-5 space-y-2 text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="text-right text-slate-800 break-all">{v}</dd>
                </div>
              ))}
            </dl>
            <h4 className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">Hoạt động</h4>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {[
                ['Khóa học ghi danh', activity.enrollments],
                ['Lượt thi', activity.exam_attempts],
                ['Bài nộp', activity.submissions],
                ['Bình luận', activity.discussions]
              ].map(([label, n]) => (
                <div key={label} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-lg font-semibold text-slate-900">{n ?? '—'}</p>
                  <p className="text-xs text-slate-500">{label}</p>
                </div>
              ))}
            </div>
            {detail.role !== 'Learner' && (
              <CourseSection
                title="Khóa học phụ trách"
                empty={
                  detail.role === 'Teacher'
                    ? 'Chưa phụ trách khóa nào. Phân công ở trang Khóa học.'
                    : 'Quản trị viên sửa được mọi khóa học.'
                }
                courses={detail.teachingCourses || []}
                renderMeta={teachingMeta}
              />
            )}
            {(detail.role === 'Learner' || (detail.enrolledCourses || []).length > 0) && (
              <CourseSection
                title="Khóa học đang theo học"
                empty="Chưa ghi danh khóa học nào."
                courses={detail.enrolledCourses || []}
                renderMeta={progressMeta}
              />
            )}
          </>
        )}
      </aside>
    </div>
  );
};

/**
 * Trang Quản trị tài khoản: tìm kiếm, lọc, phân quyền, khóa / mở khóa (chỉ Admin).
 */
const ManageUsersPage = () => {
  const { user: me } = useAuth();
  const [filters, setFilters] = useState({ search: '', role: '', status: '' });
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ users: [], pagination: { totalPages: 1, totalCount: 0 }, stats: null });
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [detailId, setDetailId] = useState(null);

  // Gõ xong 400ms mới tìm
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() }));
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let isMounted = true;
    const params = { page, limit: PAGE_SIZE };
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params[k] = v;
    });
    adminUserApi
      .getUsers(params)
      .then((res) => isMounted && setData(res.data))
      .catch((err) => isMounted && toast.error(err?.message || 'Không tải được danh sách tài khoản'))
      .finally(() => isMounted && setLoading(false));
    return () => {
      isMounted = false;
    };
  }, [filters, page, reloadKey]);

  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const setFilter = (key, value) => {
    setLoading(true);
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const runAction = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const res =
        pending.type === 'role'
          ? await adminUserApi.changeRole(pending.user.id, pending.role)
          : await adminUserApi.setActive(pending.user.id, pending.type === 'unlock');
      toast.success(res.message);
      setPending(null);
      reload();
    } catch (err) {
      toast.error(err?.message || 'Thao tác thất bại');
    } finally {
      setBusy(false);
    }
  };

  const stats = data.stats;
  const { totalPages, totalCount } = data.pagination;
  const statCards = stats
    ? [
        ['Tổng tài khoản', stats.total, 'text-slate-900'],
        ['Đang hoạt động', stats.active, 'text-emerald-600'],
        ['Đã khóa', stats.locked, 'text-rose-600'],
        ['Quản trị viên', stats.byRole?.Admin ?? 0, 'text-rose-700'],
        ['Giáo viên', stats.byRole?.Teacher ?? 0, 'text-blue-700'],
        ['Học viên', stats.byRole?.Learner ?? 0, 'text-emerald-700']
      ]
    : [];

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-indigo-100 text-indigo-600">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Quản lý tài khoản</h1>
              <p className="text-sm text-slate-500">Phân quyền, khóa hoặc mở khóa tài khoản người dùng</p>
            </div>
          </div>
          <button
            type="button"
            onClick={reload}
            className="whitespace-nowrap inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>

        {stats && (
          <div className="grid grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
            {statCards.map(([label, n, color]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
                <p className={`text-xl sm:text-2xl font-bold ${color}`}>{n}</p>
                <p className="text-[11px] sm:text-xs text-slate-500">{label}</p>
              </div>
            ))}
          </div>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap gap-3 p-4 border-b border-slate-100">
            <label className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setLoading(true);
                  setSearchInput(e.target.value);
                }}
                placeholder="Tìm theo tên đăng nhập, họ tên hoặc email"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
            </label>
            <select
              value={filters.role}
              onChange={(e) => setFilter('role', e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              aria-label="Lọc theo vai trò"
            >
              <option value="">Tất cả vai trò</option>
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <select
              value={filters.status}
              onChange={(e) => setFilter('status', e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              aria-label="Lọc theo trạng thái"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="locked">Đã khóa</option>
            </select>
          </div>

          {!loading && data.users.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-slate-500">Không có tài khoản nào khớp bộ lọc</p>
          )}

          {/* Màn hình nhỏ hơn 1024px: mỗi tài khoản là 1 thẻ (2 cột trên máy tính bảng) */}
          <ul className="lg:hidden grid sm:grid-cols-2 gap-3 p-3">
            {data.users.map((u) => {
              const isMe = Number(u.id) === Number(me?.id);
              const handlers = {
                onDetail: () => setDetailId(u.id),
                onLock: () => setPending({ type: 'lock', user: u }),
                onUnlock: () => setPending({ type: 'unlock', user: u })
              };
              return (
                <li key={u.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <Avatar user={u} />
                    <AccountName user={u} isMe={isMe} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <RoleSelect user={u} isMe={isMe} onChange={(role) => setPending({ type: 'role', user: u, role })} />
                    <StatusBadge active={u.is_active} />
                    <span className="text-xs text-slate-500">Tạo {formatDate(u.created_at)}</span>
                  </div>
                  <RowActions user={u} isMe={isMe} {...handlers} />
                </li>
              );
            })}
          </ul>

          {/* Từ 1024px: bảng */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-500 border-b border-slate-100">
                  <th className="px-4 py-3 font-medium">Tài khoản</th>
                  <th className="px-4 py-3 font-medium">Vai trò</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Ngày tạo</th>
                  <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => {
                  const isMe = Number(u.id) === Number(me?.id);
                  return (
                    <tr key={u.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                      <td className="px-4 py-3 max-w-[18rem]">
                        <div className="flex items-center gap-3">
                          <Avatar user={u} />
                          <AccountName user={u} isMe={isMe} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <RoleSelect user={u} isMe={isMe} onChange={(role) => setPending({ type: 'role', user: u, role })} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge active={u.is_active} />
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDate(u.created_at)}</td>
                      <td className="px-4 py-3">
                        <RowActions
                          user={u}
                          isMe={isMe}
                          onDetail={() => setDetailId(u.id)}
                          onLock={() => setPending({ type: 'lock', user: u })}
                          onUnlock={() => setPending({ type: 'unlock', user: u })}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between px-4 py-3 text-sm text-slate-600">
            <span>Tổng cộng: {totalCount} tài khoản</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => p - 1);
                }}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                aria-label="Trang trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span>
                Trang {page}/{totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => p + 1);
                }}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                aria-label="Trang sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <ConfirmDialog action={pending} busy={busy} onCancel={() => setPending(null)} onConfirm={runAction} />
      {detailId && <UserDetail userId={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
};

export default ManageUsersPage;
