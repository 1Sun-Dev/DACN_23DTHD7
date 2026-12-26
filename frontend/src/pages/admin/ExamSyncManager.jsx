import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  RefreshCw,
  CloudDownload,
  Clock,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Info,
  Upload,
  FileCode2,
  Eye,
  Globe,
  EyeOff,
  Trash2,
  BadgeCheck,
  X,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import examSyncApi from '../../services/examSyncApi';
import Study4AutoSyncSection from '../../components/admin/Study4AutoSyncSection';
import { partNumber } from '../../utils/examDisplay';

const STATUS_BADGE = {
  DOWNLOADED: { label: 'DOWNLOADED', className: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  PARTIAL: { label: 'PARTIAL', className: 'bg-amber-100 text-amber-800 border-amber-200' },
  CHANGED: { label: 'CHANGED', className: 'bg-violet-100 text-violet-700 border-violet-200' },
  NO_UPDATE: { label: 'NO_UPDATE', className: 'bg-blue-100 text-blue-700 border-blue-200' },
  FAILED: { label: 'FAILED', className: 'bg-rose-100 text-rose-700 border-rose-200' }
};

const OUTCOME_TEXT = {
  DOWNLOADED: 'Đã tạo đề nháp',
  CHANGED: 'Đề đã có, nội dung nguồn thay đổi',
  NO_UPDATE: 'Đề đã có, không thay đổi',
  FAILED: 'Lỗi, không nhập được'
};

const TRIGGER_TEXT = { upload: 'Upload', feed: 'Feed JSON', cli: 'Dòng lệnh (CLI)', crawler: 'Study4 Worker' };

/** Người chạy: tài khoản bấm nút; lượt không gắn tài khoản là lịch/webhook (feed) hoặc dòng lệnh */
const runnerLabel = (log) =>
  log.triggered_by_name ||
  (log.trigger_type === 'feed' || log.trigger_type === 'crawler' ? 'Tự động' : log.trigger_type === 'cli' ? 'Dòng lệnh' : '-');

const EXAM_TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'draft', label: 'Nháp' },
  { key: 'published', label: 'Đã xuất bản' },
  { key: 'changed', label: 'Nguồn thay đổi' }
];

const PAGE_SIZE = 10;

const StatusBadge = ({ status }) => {
  const badge = STATUS_BADGE[status] || { label: status, className: 'bg-slate-100 text-slate-700 border-slate-200' };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.className}`}
    >
      {status === 'DOWNLOADED' && <CheckCircle2 className="w-3 h-3" />}
      {status === 'FAILED' && <AlertCircle className="w-3 h-3" />}
      {badge.label}
    </span>
  );
};

const formatDate = (value) => (value ? new Date(value).toLocaleString('vi-VN') : '-');
const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`);

/* ---------------------------------------------------------------- Upload */

const FilePicker = ({ label, hint, required, file, onChange, inputRef, disabled }) => (
  <div className="border border-dashed border-slate-300 rounded-2xl p-4 bg-slate-50/60 space-y-2">
    <div className="flex items-center justify-between gap-2">
      <div>
        <div className="text-sm font-semibold text-slate-800">
          {label} {required ? <span className="text-rose-600">*</span> : <span className="text-slate-400 font-normal">(tùy chọn)</span>}
        </div>
        <div className="text-xs text-slate-500">{hint}</div>
      </div>
      <FileCode2 className="w-5 h-5 text-slate-400 shrink-0" />
    </div>
    <div className="flex items-center gap-2">
      <label
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 ${
          disabled ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
        }`}
      >
        <Upload className="w-3.5 h-3.5" />
        Chọn file .html
        <input
          ref={inputRef}
          type="file"
          accept=".html,.htm,text/html"
          className="hidden"
          disabled={disabled}
          onChange={(e) => onChange(e.target.files?.[0] || null)}
        />
      </label>
      {file ? (
        <span className="flex items-center gap-1.5 text-xs text-slate-700 min-w-0">
          <span className="truncate" title={file.name}>{file.name}</span>
          <span className="text-slate-400 shrink-0">({formatSize(file.size)})</span>
          {!disabled && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                if (inputRef.current) inputRef.current.value = '';
              }}
              className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
              aria-label="Bỏ file"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </span>
      ) : (
        <span className="text-xs text-slate-400">Chưa chọn file</span>
      )}
    </div>
  </div>
);

const ImportResultPanel = ({ result, message, onClose }) => {
  if (!result) return null;
  const warnings = result.parserWarnings || [];
  return (
    <div className="border border-slate-200 rounded-2xl p-4 space-y-3 bg-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <StatusBadge status={result.status} />
          <span className="text-sm font-semibold text-slate-800">{message}</span>
        </div>
        <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer" aria-label="Đóng">
          <X className="w-4 h-4" />
        </button>
      </div>

      {(result.results || []).map((r, i) => (
        <div key={`${r.sourceExamId}-${i}`} className="bg-slate-50 rounded-xl p-3 text-xs space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-bold text-slate-900">{r.title || r.sourceExamId || 'Đề không tên'}</span>
            <span className="font-mono text-slate-500">{r.sourceExamId}</span>
            <span className={r.outcome === 'FAILED' ? 'text-rose-600 font-semibold' : 'text-slate-600'}>
              {OUTCOME_TEXT[r.outcome] || r.outcome}
            </span>
            {r.examId && (
              <Link to={`/admin/exam-sync/exams/${r.examId}`} className="text-blue-600 font-semibold hover:underline">
                Xem trước đề #{r.examId}
              </Link>
            )}
          </div>
          {r.stats && (
            <div className="text-slate-600">
              Hợp lệ <b>{r.stats.validQuestions ?? 0}</b> / {r.stats.totalQuestions ?? 0} câu
              {r.stats.droppedQuestions > 0 && (
                <span className="text-amber-700"> &middot; loại {r.stats.droppedQuestions} câu</span>
              )}
              {r.totalGroups != null && <span> &middot; {r.totalGroups} nhóm câu</span>}
            </div>
          )}
          {r.errors?.length > 0 && (
            <ul className="list-disc pl-5 text-rose-700 space-y-0.5">
              {r.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {r.dropped?.length > 0 && (
            <details>
              <summary className="cursor-pointer text-amber-800 font-semibold">Câu bị loại ({r.dropped.length})</summary>
              <ul className="mt-1.5 space-y-0.5 text-slate-700">
                {r.dropped.map((d, j) => (
                  <li key={`${d.ref}-${j}`}>
                    <span className="font-mono">{d.ref}</span>: {(d.reasons || []).join('; ')}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ))}

      {warnings.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-amber-800 font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> Cảnh báo của parser ({warnings.length})
          </summary>
          <ul className="mt-1.5 list-disc pl-5 space-y-0.5 text-slate-700">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};

const UploadSection = ({ onImported }) => {
  const [detailsFile, setDetailsFile] = useState(null);
  const [resultFile, setResultFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lastResult, setLastResult] = useState(null);
  const detailsRef = useRef(null);
  const resultRef = useRef(null);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!detailsFile || uploading) return;
    setUploading(true);
    setProgress(0);
    try {
      const res = await examSyncApi.uploadStudy4Html({ details: detailsFile, result: resultFile }, (evt) => {
        if (evt.total) setProgress(Math.round((evt.loaded / evt.total) * 100));
      });
      setLastResult({ data: res?.data, message: res?.message });
      toast.success(res?.message || 'Đã nhập đề');
      setDetailsFile(null);
      setResultFile(null);
      if (detailsRef.current) detailsRef.current.value = '';
      if (resultRef.current) resultRef.current.value = '';
    } catch (err) {
      // 422 = đề không đạt ngưỡng hợp lệ: backend vẫn trả chi tiết trong err.data.data
      if (err?.data?.data?.results) {
        setLastResult({ data: err.data.data, message: err.message });
      }
      toast.error(err?.message || 'Upload thất bại');
    } finally {
      setUploading(false);
      onImported();
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Upload className="w-4 h-4 text-blue-600" /> Dự phòng: nhập đề từ HTML study4
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Làm bài trên study4 rồi nộp. Ở trang kết quả, mở <b>“Xem đáp án chi tiết”</b> và lưu trang bằng Ctrl+S (dạng
          “Chỉ HTML” hoặc “Webpage, Complete”). Đề được nhập ở dạng <b>nháp</b>, cần xem trước rồi mới xuất bản.
        </p>
      </div>

      <form onSubmit={handleUpload} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FilePicker
            label="Trang “Đáp án chi tiết”"
            hint="Đề, phương án, đáp án, lời giải, transcript, bản dịch"
            required
            file={detailsFile}
            onChange={setDetailsFile}
            inputRef={detailsRef}
            disabled={uploading}
          />
          <FilePicker
            label="Trang “Kết quả thi”"
            hint="Bảng đáp án để đối chiếu và nhãn dạng câu (topic)"
            file={resultFile}
            onChange={setResultFile}
            inputRef={resultRef}
            disabled={uploading}
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={!detailsFile || uploading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition cursor-pointer disabled:bg-slate-300 disabled:cursor-not-allowed"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {uploading ? (progress < 100 ? `Đang tải lên ${progress}%` : 'Đang phân tích & lưu đề...') : 'Nhập đề'}
          </button>
          <span className="text-xs text-slate-400">Tối đa 15 MB mỗi file</span>
        </div>
      </form>

      <ImportResultPanel result={lastResult?.data} message={lastResult?.message} onClose={() => setLastResult(null)} />
    </section>
  );
};

/* ---------------------------------------------------------------- Danh sách đề */

const PartCounts = ({ counts }) => {
  // Key từ CSDL là 'Part1'…'Part7' / 'General'
  const entries = Object.entries(counts || {})
    .map(([part, cnt]) => [partNumber(part) || 'Chung', cnt])
    .sort(([a], [b]) => (Number(a) || 99) - (Number(b) || 99));
  if (entries.length === 0) return <span className="text-slate-400">-</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map(([part, cnt]) => (
        <span key={part} className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium" title={`${typeof part === 'number' ? `Part ${part}` : part}: ${cnt} câu`}>
          {typeof part === 'number' ? `P${part}` : part}: {cnt}
        </span>
      ))}
    </div>
  );
};

const SyncedExamsSection = ({ reloadKey, onChanged }) => {
  const [tab, setTab] = useState('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ totalCount: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await examSyncApi.listSyncedExams({ status: tab, page, limit: PAGE_SIZE });
        if (!isMounted) return;
        setItems(res?.data || []);
        setPagination(res?.pagination || { totalCount: 0, totalPages: 1 });
      } catch (err) {
        if (isMounted) toast.error(err?.message || 'Không thể tải danh sách đề đồng bộ');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [tab, page, reloadKey]);

  const runAction = async (exam, action) => {
    const confirmText = {
      publish: `Xuất bản đề "${exam.title}"? Học viên sẽ thấy và làm được đề này.`,
      unpublish: `Gỡ xuất bản đề "${exam.title}"?`,
      delete: `Xóa đề nháp "${exam.title}"? Câu hỏi chỉ thuộc đề này cũng bị xóa. Không hoàn tác được.`,
      dismiss: `Bỏ đánh dấu "nguồn thay đổi" và giữ nguyên bản hiện tại của đề "${exam.title}"?`
    }[action];
    if (!window.confirm(confirmText)) return;

    const call = {
      publish: examSyncApi.publishSyncedExam,
      unpublish: examSyncApi.unpublishSyncedExam,
      delete: examSyncApi.deleteSyncedExam,
      dismiss: examSyncApi.dismissSourceChange
    }[action];

    setBusyId(exam.id);
    try {
      const res = await call(exam.id);
      toast.success(res?.message || 'Đã cập nhật');
      if (action === 'delete' && items.length === 1 && page > 1) setPage((p) => p - 1);
      onChanged();
    } catch (err) {
      toast.error(err?.message || 'Thao tác thất bại');
    } finally {
      setBusyId(null);
    }
  };

  const actionBtn = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50';

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900">Đề thi đồng bộ</h2>
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
          {EXAM_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                tab === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" /> Đang tải danh sách đề...
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 text-center text-slate-500 text-sm flex flex-col items-center gap-2">
          <Info className="w-6 h-6 text-slate-400" /> Chưa có đề nào trong mục này.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="px-5 py-3">Đề thi</th>
                <th className="px-5 py-3">Số câu theo Part</th>
                <th className="px-5 py-3">Trạng thái</th>
                <th className="px-5 py-3">Ngày nhập</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {items.map((exam) => {
                const isBusy = busyId === exam.id;
                const isChanged = Boolean(exam.source_checksum_changed_at);
                return (
                  <tr key={exam.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-5 py-3.5 max-w-sm">
                      <div className="font-semibold text-slate-900">{exam.title}</div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        #{exam.id} &middot; {exam.source_exam_id}
                        {exam.source_url && (
                          <>
                            {' '}&middot;{' '}
                            <a href={exam.source_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                              nguồn
                            </a>
                          </>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {exam.total_questions} câu &middot; {exam.duration_minutes} phút
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <PartCounts counts={exam.part_counts} />
                    </td>
                    <td className="px-5 py-3.5 space-y-1">
                      {exam.is_published ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                          <Globe className="w-3 h-3" /> Đã xuất bản
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                          Nháp
                        </span>
                      )}
                      {isChanged && (
                        <div>
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-violet-100 text-violet-700"
                            title={`Phát hiện lúc ${formatDate(exam.source_checksum_changed_at)}`}
                          >
                            <AlertTriangle className="w-3 h-3" /> Nguồn thay đổi
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap">{formatDate(exam.created_at)}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Link
                          to={`/admin/exam-sync/exams/${exam.id}`}
                          className={`${actionBtn} bg-slate-100 text-slate-700 hover:bg-slate-200`}
                        >
                          <Eye className="w-3.5 h-3.5" /> Xem trước
                        </Link>
                        {exam.is_published ? (
                          <button type="button" disabled={isBusy} onClick={() => runAction(exam, 'unpublish')} className={`${actionBtn} bg-amber-50 text-amber-800 hover:bg-amber-100`}>
                            <EyeOff className="w-3.5 h-3.5" /> Gỡ
                          </button>
                        ) : (
                          <button type="button" disabled={isBusy} onClick={() => runAction(exam, 'publish')} className={`${actionBtn} bg-emerald-600 text-white hover:bg-emerald-700`}>
                            <Globe className="w-3.5 h-3.5" /> Xuất bản
                          </button>
                        )}
                        {isChanged && (
                          <button type="button" disabled={isBusy} onClick={() => runAction(exam, 'dismiss')} className={`${actionBtn} bg-violet-50 text-violet-700 hover:bg-violet-100`}>
                            <BadgeCheck className="w-3.5 h-3.5" /> Giữ bản này
                          </button>
                        )}
                        {!exam.is_published && (
                          <button type="button" disabled={isBusy} onClick={() => runAction(exam, 'delete')} className={`${actionBtn} bg-rose-50 text-rose-700 hover:bg-rose-100`}>
                            <Trash2 className="w-3.5 h-3.5" /> Xóa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="px-6 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>{pagination.totalCount} đề</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer" aria-label="Trang trước">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span>
              Trang {page} / {pagination.totalPages}
            </span>
            <button type="button" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)} className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer" aria-label="Trang sau">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

/* ---------------------------------------------------------------- Lịch sử */

/** Dải trạng thái đồng bộ tự động (lịch chạy + webhook) */
const AutoSyncStatus = ({ schedule }) => {
  if (!schedule) return null;
  const items = [
    [
      'Lịch tự động',
      schedule.enabled ? `Mỗi ${schedule.intervalMinutes} phút` : 'Tắt (đặt EXAM_SYNC_INTERVAL_MINUTES)',
      schedule.enabled
    ],
    ['Webhook nguồn đề', schedule.webhookEnabled ? 'Đang bật' : 'Tắt (đặt EXAM_SYNC_WEBHOOK_SECRET)', schedule.webhookEnabled],
    ['Lượt tự động gần nhất', schedule.lastRunAt ? `${formatDate(schedule.lastRunAt)} · ${schedule.lastStatus}` : 'Chưa chạy từ lần khởi động server', Boolean(schedule.lastRunAt)],
    ['Lượt kế tiếp', schedule.nextRunAt ? formatDate(schedule.nextRunAt) : '-', Boolean(schedule.nextRunAt)]
  ];
  return (
    <div className="px-6 py-3 border-b border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
      {items.map(([label, value, on]) => (
        <div key={label}>
          <div className="text-slate-500">{label}</div>
          <div className={`font-semibold ${on ? 'text-emerald-700' : 'text-slate-600'}`}>{value}</div>
        </div>
      ))}
    </div>
  );
};

const SyncLogsSection = ({ reloadKey }) => {
  const [logs, setLogs] = useState([]);
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setLoading(true);
      examSyncApi
        .getSchedule()
        .then((res) => isMounted && setSchedule(res?.data || null))
        .catch(() => {});
      try {
        const res = await examSyncApi.getExamSyncLogs(30);
        if (isMounted) setLogs(res?.data || []);
      } catch (err) {
        if (isMounted) toast.error(err?.message || 'Không thể tải lịch sử đồng bộ đề thi');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [reloadKey]);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-500" />
          <h2 className="text-base font-bold text-slate-900">Lịch sử các lượt nhập</h2>
        </div>
        <span className="text-xs text-slate-500 font-medium">{logs.length} lượt gần nhất</span>
      </div>
      <AutoSyncStatus schedule={schedule} />

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" /> Đang tải lịch sử...
        </div>
      ) : logs.length === 0 ? (
        <div className="py-12 text-center text-slate-500 text-sm flex flex-col items-center gap-2">
          <Info className="w-6 h-6 text-slate-400" /> Chưa có lượt nhập nào.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="px-5 py-3">Thời gian</th>
                <th className="px-5 py-3">Nguồn / cách nhập</th>
                <th className="px-5 py-3">Người chạy</th>
                <th className="px-5 py-3">Trạng thái</th>
                <th className="px-5 py-3 text-center">Đề mới</th>
                <th className="px-5 py-3 text-center">Câu bị loại</th>
                <th className="px-5 py-3 text-right">Thời lượng</th>
                <th className="px-5 py-3">Lỗi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 text-slate-700 whitespace-nowrap">{formatDate(log.checked_at)}</td>
                  <td className="px-5 py-3.5 text-xs">
                    <div className="font-mono text-slate-700">{log.source_name}</div>
                    <div className="text-slate-500">{TRIGGER_TEXT[log.trigger_type] || log.trigger_type || '-'}</div>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">{runnerLabel(log)}</td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <StatusBadge status={log.status} />
                  </td>
                  <td className="px-5 py-3.5 text-center font-bold text-slate-900">{log.new_exams_count ?? 0}</td>
                  <td className="px-5 py-3.5 text-center text-slate-600">{log.failed_items_count ?? 0}</td>
                  <td className="px-5 py-3.5 text-right text-slate-600 whitespace-nowrap">{log.execution_time_ms} ms</td>
                  <td className="px-5 py-3.5 text-rose-600 text-xs max-w-xs truncate" title={log.error_message || ''}>
                    {log.error_message || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

/* ---------------------------------------------------------------- Trang */

const ExamSyncManager = () => {
  const [reloadKey, setReloadKey] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const reloadAll = () => setReloadKey((k) => k + 1);

  const handleTriggerSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await examSyncApi.triggerExamSync();
      toast.success(res?.message || 'Đã kiểm tra nguồn');
    } catch (err) {
      toast.error(err?.message || 'Đồng bộ đề thi thất bại');
    } finally {
      setSyncing(false);
      reloadAll();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl shrink-0">
              <CloudDownload className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Thu thập &amp; Đồng bộ Đề thi</h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Tự động lấy đề TOEIC đủ 7 Part từ study4, xem trước, xuất bản và theo dõi các lượt nhập.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={reloadAll}
              className="whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> Làm mới
            </button>
            <button
              type="button"
              onClick={handleTriggerSync}
              disabled={syncing}
              title="Tải feed JSON từ EXAM_SOURCE_URL cấu hình trên server"
              className="whitespace-nowrap inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
            >
              {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudDownload className="w-4 h-4" />}
              Đồng bộ từ feed JSON
            </button>
          </div>
        </section>

        <Study4AutoSyncSection onImported={reloadAll} />
        <SyncedExamsSection reloadKey={reloadKey} onChanged={reloadAll} />
        <UploadSection onImported={reloadAll} />
        <SyncLogsSection reloadKey={reloadKey} />
      </main>
    </div>
  );
};

export default ExamSyncManager;
