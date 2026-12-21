import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Users,
  BookOpen,
  FileQuestion,
  PenTool,
  Bot,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  CheckCircle2,
  RefreshCw,
  CloudDownload,
  AlertTriangle,
  Lock
} from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import adminDashboardApi from '../../services/adminDashboardApi';

// Màu + biểu tượng cho từng thẻ (theo key từ API)
const CARD_STYLE = {
  learners: { bg: 'bg-emerald-500', icon: Users },
  courses: { bg: 'bg-emerald-500', icon: BookOpen },
  attempts: { bg: 'bg-violet-400', icon: FileQuestion },
  submissions: { bg: 'bg-sky-500', icon: PenTool },
  ai: { bg: 'bg-orange-400', icon: Bot }
};

const TODO_ICON = {
  submissions: PenTool,
  ai: Bot,
  drafts: CloudDownload,
  changed: AlertTriangle,
  locked: Lock
};

const formatNumber = (n) => Number(n || 0).toLocaleString('vi-VN');

/** Thẻ số liệu màu: số lớn, nhãn, dòng phụ (so với tháng trước) và biểu tượng mờ bên phải */
const StatCard = ({ card }) => {
  const style = CARD_STYLE[card.key] || CARD_STYLE.ai;
  const Icon = style.icon;
  const up = card.trend !== null && card.trend >= 0;
  return (
    <Link
      to={card.link}
      className={`${style.bg} relative overflow-hidden rounded-lg p-5 sm:p-6 text-white shadow-sm hover:shadow-md hover:-translate-y-0.5 transition`}
    >
      <div className="relative z-10 pr-14">
        <p className="text-3xl font-bold tracking-tight">{formatNumber(card.value)}</p>
        <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-white/90">{card.label}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          {card.trend !== null && (
            <span className="inline-flex items-center gap-1 rounded bg-white/20 px-2 py-0.5 font-semibold">
              {up ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
              {Math.abs(card.trend)}%
            </span>
          )}
          {card.delta !== null && card.deltaLabel && (
            <span className="text-white/85">
              {formatNumber(card.delta)} {card.deltaLabel}
            </span>
          )}
        </div>
      </div>
      <Icon className="absolute right-4 top-5 w-12 h-12 text-white/30" strokeWidth={1.75} />
    </Link>
  );
};

const CardSkeleton = () => <div className="h-[132px] rounded-lg bg-slate-200 animate-pulse" />;

/**
 * Trang Tổng quan của khu làm việc (Admin & Giáo viên): 4 thẻ số liệu + việc cần xử lý.
 * Toàn bộ là số thật từ /api/admin/dashboard.
 */
const AdminDashboardPage = () => {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isMounted = true;
    adminDashboardApi
      .get()
      .then((res) => isMounted && setData(res.data))
      .catch((err) => isMounted && toast.error(err?.message || 'Không tải được số liệu tổng quan'))
      .finally(() => isMounted && setLoading(false));
    return () => {
      isMounted = false;
    };
  }, [reloadKey]);

  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const todos = data?.todos || [];

  return (
    <main className="p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Xin chào, {user?.full_name || user?.username}</h2>
          <p className="text-sm text-slate-500">
            {user?.role === 'Admin' ? 'Tình hình hệ thống hôm nay' : 'Tình hình giảng dạy hôm nay'}
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Làm mới
        </button>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6">
        {loading && !data
          ? [0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)
          : (data?.cards || []).map((card) => <StatCard key={card.key} card={card} />)}
      </section>

      <section className="bg-white rounded-lg shadow-sm border border-slate-200">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800">Cần xử lý</h3>
        </div>
        {!loading && todos.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            Không có việc tồn đọng.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {todos.map((t) => {
              const Icon = TODO_ICON[t.key] || ChevronRight;
              return (
                <li key={t.key}>
                  <Link to={t.link} className="flex items-center gap-4 px-5 sm:px-6 py-4 hover:bg-slate-50 transition">
                    <span className="p-2.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="flex-1 min-w-0 text-sm text-slate-700">{t.label}</span>
                    <span className="min-w-[2rem] text-center rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 text-xs font-semibold">
                      {formatNumber(t.count)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
};

export default AdminDashboardPage;
