import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Bot, RefreshCw, Loader2, CheckCircle2, AlertTriangle, XCircle, Ban, ListChecks, Download, Eye } from 'lucide-react';
import examSyncApi from '../../services/examSyncApi';

const MAX_PER_JOB = 3;
const POLL_MS = 4000;

const LOCAL_STATUS = {
  new: { label: 'Chưa có', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  draft: { label: 'Nháp', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  published: { label: 'Đã xuất bản', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  changed: { label: 'Nguồn đổi', cls: 'bg-violet-50 text-violet-700 border-violet-200' }
};

const ITEM_STATUS = {
  queued: { label: 'Chờ', cls: 'text-slate-500' },
  running: { label: 'Đang lấy', cls: 'text-blue-600' },
  imported: { label: 'Đã nhập nháp', cls: 'text-emerald-700' },
  no_update: { label: 'Đã có, không đổi', cls: 'text-slate-600' },
  changed: { label: 'Nguồn đổi nội dung', cls: 'text-violet-700' },
  failed: { label: 'Lỗi', cls: 'text-rose-600' },
  cancelled: { label: 'Đã hủy', cls: 'text-slate-400' }
};

const STAGE_TEXT = {
  open_test: 'mở đề',
  check_previous: 'xem kết quả cũ',
  take_test: 'làm bài',
  submit: 'nộp bài',
  fetch_result: 'tải kết quả',
  fetch_details: 'tải đáp án chi tiết',
  import: 'nhập vào hệ thống'
};

const JOB_STATUS = {
  queued: 'Đang chờ',
  running: 'Đang chạy',
  succeeded: 'Hoàn tất',
  partial: 'Xong một phần',
  failed: 'Thất bại',
  blocked: 'Bị study4 chặn',
  cancelled: 'Đã hủy'
};
const TRIGGER = { manual: 'Bấm tay', schedule: 'Lịch', webhook: 'Lịch (worker)' };
const ACTIVE = ['queued', 'running'];

const formatDate = (v) => (v ? new Date(v).toLocaleString('vi-VN') : '-');

/** Ô trạng thái worker, giống "Ollama Online / Offline" ở trang Câu hỏi AI */
const WorkerBadge = ({ health, loading }) => {
  if (loading && !health) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang kiểm tra worker…
      </span>
    );
  }
  if (!health?.online) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <XCircle className="w-3.5 h-3.5" /> {health?.configured === false ? 'Chưa cấu hình worker' : 'Worker Offline'}
      </span>
    );
  }
  if (health.loggedIn === false) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
        <AlertTriangle className="w-3.5 h-3.5" /> Worker Online · chưa đăng nhập study4
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
      <CheckCircle2 className="w-3.5 h-3.5" /> Worker Online{health.loggedIn ? ' · đã đăng nhập study4' : ''}
    </span>
  );
};

const WorkerHint = ({ health }) => {
  if (!health) return null;
  let text = null;
  if (health.configured === false) {
    text = 'Backend chưa có STUDY4_WORKER_URL và STUDY4_WORKER_TOKEN. Xem README mục "Tự động lấy đề study4".';
  } else if (!health.online) {
    text = `Không gọi được worker${health.error ? `: ${health.error}` : ''}. Trên máy chạy worker: bật "npm start" trong study4-worker và ngrok.`;
  } else if (health.loggedIn === false) {
    text = 'Worker chưa đăng nhập study4 (hoặc phiên đã hết hạn). Trên máy chạy worker, chạy "npm run login" rồi bấm Kiểm tra lại.';
  } else if (health.loginError) {
    text = `Worker không kiểm tra được phiên study4: ${health.loginError}`;
  }
  if (!text) return null;
  return <p className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">{text}</p>;
};

const JobPanel = ({ job, onCancel, cancelling }) => {
  const active = ACTIVE.includes(job.status);
  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-200">
        <div className="text-sm font-semibold text-slate-800 flex items-center gap-2">
          {active ? <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> : <ListChecks className="w-4 h-4 text-slate-500" />}
          Lượt #{job.id} · {JOB_STATUS[job.status] || job.status}
          <span className="font-normal text-xs text-slate-500">
            {TRIGGER[job.trigger_type] || job.trigger_type}
            {job.requested_by_name ? ` · ${job.requested_by_name}` : ''} · {formatDate(job.created_at)}
          </span>
        </div>
        {active && (
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelling}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Ban className="w-3.5 h-3.5" /> Hủy
          </button>
        )}
      </div>
      {job.error && <p className="px-4 py-2 text-xs text-rose-600 border-b border-slate-100">{job.error}</p>}
      <ul className="divide-y divide-slate-100">
        {(job.items || []).map((it) => {
          const st = ITEM_STATUS[it.status] || ITEM_STATUS.queued;
          return (
            <li key={it.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <div className="font-medium text-slate-800 truncate">{it.title || it.source_exam_id}</div>
                <div className="text-xs text-slate-500">
                  {it.source_exam_id}
                  {it.valid_questions != null && ` · ${it.valid_questions}/${it.total_questions} câu hợp lệ`}
                  {it.media_mirrored ? ` · ${it.media_mirrored} file media lên Cloudinary` : ''}
                </div>
                {it.error && <div className="text-xs text-rose-600 mt-0.5">{it.error}</div>}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className={`text-xs font-semibold ${st.cls}`}>
                  {it.status === 'running' && <Loader2 className="inline w-3 h-3 mr-1 animate-spin" />}
                  {st.label}
                  {it.status === 'running' && it.stage ? `: ${STAGE_TEXT[it.stage] || it.stage}` : ''}
                </span>
                {it.exam_id && (
                  <Link
                    to={`/admin/exam-sync/exams/${it.exam_id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                  >
                    <Eye className="w-3.5 h-3.5" /> Xem trước
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/**
 * Khối "Tự động lấy đề từ study4": trạng thái worker, danh sách đề trên study4, tạo lượt lấy đề và theo dõi tiến độ.
 */
const Study4AutoSyncSection = ({ onImported }) => {
  const [health, setHealth] = useState(null);
  const [checking, setChecking] = useState(true);
  const [catalog, setCatalog] = useState(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [selected, setSelected] = useState([]);
  const [job, setJob] = useState(null);
  const [recentJobs, setRecentJobs] = useState([]);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const pollRef = useRef(null);

  const [healthReq, setHealthReq] = useState({ n: 0, refresh: false });
  const [jobsKey, setJobsKey] = useState(0);
  const checkHealth = (refresh = false) => setHealthReq((r) => ({ n: r.n + 1, refresh }));
  const loadJobs = () => setJobsKey((k) => k + 1);

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      setChecking(true);
      try {
        const res = await examSyncApi.getCrawlerHealth(healthReq.refresh);
        if (mounted) setHealth(res.data);
      } catch (err) {
        if (mounted) setHealth({ online: false, error: err?.message });
      } finally {
        if (mounted) setChecking(false);
      }
    };
    run();
    return () => {
      mounted = false;
    };
  }, [healthReq]);

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      try {
        const res = await examSyncApi.listCrawlJobs(5);
        const list = res.data || [];
        if (!mounted) return;
        setRecentJobs(list);
        const active = list.find((j) => ACTIVE.includes(j.status));
        if (active) {
          const detail = await examSyncApi.getCrawlJob(active.id);
          if (mounted) setJob(detail.data);
        }
      } catch {
        // bảng chưa có (chưa chạy migration 14) -> bỏ qua, phần trạng thái worker vẫn hiện
      }
    };
    run();
    return () => {
      mounted = false;
    };
  }, [jobsKey]);

  const loadCatalog = async (refresh = false) => {
    setLoadingCatalog(true);
    try {
      const res = await examSyncApi.getCrawlerCatalog(refresh);
      setCatalog(res.data);
      setSelected([]);
    } catch (err) {
      toast.error(err?.message || 'Không tải được danh sách đề trên study4');
    } finally {
      setLoadingCatalog(false);
    }
  };

  // Theo dõi lượt đang chạy
  useEffect(() => {
    clearTimeout(pollRef.current);
    if (!job || !ACTIVE.includes(job.status)) return undefined;
    pollRef.current = setTimeout(async () => {
      try {
        const res = await examSyncApi.getCrawlJob(job.id);
        setJob(res.data);
        if (!ACTIVE.includes(res.data.status)) {
          const imported = (res.data.items || []).filter((i) => i.status === 'imported').length;
          if (res.data.status === 'blocked') toast.error('study4 đang chặn truy cập tự động, lượt đã dừng');
          else if (imported > 0) toast.success(`Đã nhập ${imported} đề nháp mới`);
          else toast(`Lượt #${res.data.id}: ${JOB_STATUS[res.data.status] || res.data.status}`);
          onImported?.();
          loadJobs();
          if (catalog) loadCatalog();
        }
      } catch {
        // lỗi mạng tạm thời: thử lại ở nhịp sau
        setJob((j) => ({ ...j }));
      }
    }, POLL_MS);
    return () => clearTimeout(pollRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  const start = async (body) => {
    setStarting(true);
    try {
      const res = await examSyncApi.startCrawlJob(body);
      if (res.data) {
        setJob(res.data);
        setSelected([]);
        toast.success(res.message || 'Đã tạo lượt lấy đề');
      } else {
        toast(res.message || 'Không có đề mới');
      }
      loadJobs();
    } catch (err) {
      toast.error(err?.message || 'Không tạo được lượt lấy đề');
    } finally {
      setStarting(false);
    }
  };

  const cancel = async () => {
    setCancelling(true);
    try {
      const res = await examSyncApi.cancelCrawlJob(job.id);
      setJob(res.data);
      toast.success(res.message || 'Đã yêu cầu dừng');
    } catch (err) {
      toast.error(err?.message || 'Không hủy được');
    } finally {
      setCancelling(false);
    }
  };

  const toggle = (id) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_PER_JOB ? cur : [...cur, id]));

  const ready = Boolean(health?.online && health.loggedIn !== false);
  const busy = starting || Boolean(job && ACTIVE.includes(job.status));
  const newCount = catalog ? catalog.items.filter((i) => i.localStatus === 'new').length : null;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Bot className="w-4 h-4 text-blue-600" /> Tự động lấy đề từ study4
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Study4 Worker chạy trên máy cá nhân tự mở đề, nộp bài để mở đáp án và gửi về đây. Đề vào dạng <b>nháp</b>, Admin
            được báo để xem trước rồi xuất bản.
            {health?.schedule?.enabled && health.schedule.nextRunAt && (
              <> Lịch tự chạy kế tiếp: <b>{formatDate(health.schedule.nextRunAt)}</b>.</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <WorkerBadge health={health} loading={checking} />
          <button
            type="button"
            onClick={() => checkHealth(true)}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} /> Kiểm tra lại
          </button>
        </div>
      </div>

      <WorkerHint health={health} />

      {job && <JobPanel job={job} onCancel={cancel} cancelling={cancelling} />}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => start({ limit: 1 })}
          disabled={!ready || busy}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Lấy 1 đề mới
        </button>
        <button
          type="button"
          onClick={() => start({ limit: 2 })}
          disabled={!ready || busy}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border border-blue-200 text-blue-700 hover:bg-blue-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          Lấy 2 đề mới
        </button>
        <button
          type="button"
          onClick={() => loadCatalog(Boolean(catalog))}
          disabled={!health?.online || loadingCatalog}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {loadingCatalog ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListChecks className="w-4 h-4" />}
          {catalog ? 'Tải lại danh sách đề' : 'Xem đề trên study4'}
        </button>
        {catalog && (
          <span className="text-xs text-slate-500">
            {catalog.items.length} đề · {newCount} đề chưa có trong hệ thống
          </span>
        )}
      </div>

      {catalog && (
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <span>Chọn tối đa {MAX_PER_JOB} đề mỗi lượt</span>
            <button
              type="button"
              onClick={() => start({ examIds: selected })}
              disabled={!ready || busy || selected.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> Lấy đề đã chọn ({selected.length})
            </button>
          </div>
          <ul className="max-h-80 overflow-y-auto overscroll-contain divide-y divide-slate-100">
            {catalog.items.map((it) => {
              const st = LOCAL_STATUS[it.localStatus] || LOCAL_STATUS.new;
              return (
                <li key={it.sourceExamId} className="px-4 py-2 flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.includes(it.sourceExamId)}
                    onChange={() => toggle(it.sourceExamId)}
                    disabled={!selected.includes(it.sourceExamId) && selected.length >= MAX_PER_JOB}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    aria-label={`Chọn ${it.title}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-800 truncate">{it.title}</div>
                    <div className="text-xs text-slate-500">
                      {it.sourceExamId}
                      {it.questions ? ` · ${it.questions} câu` : ''}
                      {it.parts ? ` · ${it.parts} phần` : ''}
                    </div>
                  </div>
                  <span className={`shrink-0 text-xs font-semibold px-2 py-0.5 rounded-md border ${st.cls}`}>{st.label}</span>
                  {it.examId && (
                    <Link to={`/admin/exam-sync/exams/${it.examId}`} className="shrink-0 text-xs font-semibold text-blue-600 hover:underline">
                      Xem
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {recentJobs.length > 0 && (
        <details className="text-xs text-slate-600">
          <summary className="cursor-pointer font-semibold text-slate-700">Các lượt gần đây</summary>
          <ul className="mt-2 space-y-1">
            {recentJobs.map((j) => (
              <li key={j.id} className="flex flex-wrap gap-x-3">
                <button type="button" className="text-blue-600 hover:underline cursor-pointer" onClick={async () => setJob((await examSyncApi.getCrawlJob(j.id)).data)}>
                  #{j.id}
                </button>
                <span>{JOB_STATUS[j.status] || j.status}</span>
                <span>{TRIGGER[j.trigger_type] || j.trigger_type}</span>
                <span>
                  {j.done_count}/{j.total} đề
                </span>
                <span className="text-slate-400">{formatDate(j.created_at)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
};

export default Study4AutoSyncSection;
