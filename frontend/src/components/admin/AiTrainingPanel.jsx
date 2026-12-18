import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  BrainCircuit,
  Play,
  RefreshCw,
  Loader2,
  ExternalLink,
  Copy,
  Download,
  Wrench,
  X
} from 'lucide-react';
import aiTrainingApi from '../../services/aiTrainingApi';

const STATUS_STYLE = {
  queued: 'bg-slate-100 text-slate-700 border-slate-200',
  running: 'bg-amber-50 text-amber-700 border-amber-200',
  succeeded: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200'
};
const STATUS_LABEL = {
  queued: 'Đang chờ',
  running: 'Đang chạy',
  succeeded: 'Thành công',
  failed: 'Thất bại'
};

const fmtDate = (v) => (v ? new Date(v).toLocaleString('vi-VN') : '—');
const pct = (v) => (typeof v === 'number' ? `${v}%` : '—');

/**
 * Huấn luyện lại model english-qg trên Kaggle bằng dữ liệu đã duyệt của web (chỉ Admin).
 */
const AiTrainingPanel = () => {
  const [stats, setStats] = useState(null);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(null);
  const [manualConfig, setManualConfig] = useState(null);

  const activeRunId = runs.find((r) => r.status === 'queued' || r.status === 'running')?.id;

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    let isMounted = true;
    const loadAll = async () => {
      try {
        const [s, r] = await Promise.all([aiTrainingApi.getDatasetStats(), aiTrainingApi.getRuns()]);
        if (isMounted) {
          setStats(s.data);
          setRuns(r.data || []);
        }
      } catch (err) {
        if (isMounted) toast.error(err?.message || 'Không tải được dữ liệu huấn luyện');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadAll();
    return () => {
      isMounted = false;
    };
  }, [reloadKey]);

  // Đang có lượt chạy -> 30 giây hỏi lại 1 lần (kèm trạng thái notebook trên Kaggle)
  useEffect(() => {
    if (!activeRunId) return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await aiTrainingApi.getRun(activeRunId, { refresh: true });
        setRuns((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
      } catch {
        /* bỏ qua lỗi mạng tạm thời */
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [activeRunId]);

  const handleStart = async (mode) => {
    const ok = window.confirm(
      mode === 'kaggle'
        ? `Gửi ${stats?.usable ?? ''} câu Part 5 đã duyệt sang Kaggle và train lại model? (khoảng 3–5 giờ GPU)`
        : 'Tạo lượt train thủ công? Bạn sẽ nhận cấu hình để dán vào notebook trên Kaggle.'
    );
    if (!ok) return;
    setStarting(mode);
    try {
      const res = await aiTrainingApi.startRun(mode);
      toast.success(res.message);
      if (res.data?.notebookConfig) setManualConfig(res.data.notebookConfig);
    } catch (err) {
      toast.error(err?.message || 'Không tạo được lượt train');
    } finally {
      setStarting(null);
      reload();
    }
  };

  const configText = manualConfig
    ? [
        `API_BASE = "${manualConfig.API_BASE}"`,
        `RUN_ID = "${manualConfig.RUN_ID}"`,
        `RUN_TOKEN = "${manualConfig.RUN_TOKEN}"`,
        `HF_REPO_ID = "${manualConfig.HF_REPO_ID || ''}"`
      ].join('\n')
    : '';

  const busy = Boolean(activeRunId) || Boolean(starting);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl shrink-0">
            <BrainCircuit className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Huấn luyện AI (Kaggle)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Web gửi câu Part 5 đã duyệt → Kaggle train model → trả chỉ số và link model về đây. Cài model mới trên
              máy chạy Ollama: <code className="px-1 bg-slate-100 rounded">npm run ai:install-model</code>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => handleStart('manual')}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {starting === 'manual' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
            Tạo lượt thủ công
          </button>
          <button
            type="button"
            onClick={() => handleStart('kaggle')}
            disabled={busy || !stats?.kaggle_configured}
            title={stats && !stats.kaggle_configured ? 'Backend chưa cấu hình KAGGLE_USERNAME/KAGGLE_KEY' : ''}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-violet-600 hover:bg-violet-700 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {starting === 'kaggle' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            Train lại trên Kaggle
          </button>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Câu Part 5 dùng được</p>
            <p className="text-2xl font-bold text-slate-900">{stats.usable}</p>
            <p className="text-[11px] text-slate-500">
              / {stats.total_questions} câu đã duyệt • cộng bộ Kaggle tientd95/toeic-test
            </p>
          </div>
          <div className="md:col-span-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-[11px] font-semibold text-slate-500 uppercase mb-2">Theo chủ đề</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(stats.by_topic || {})
                .sort((a, b) => b[1] - a[1])
                .map(([t, n]) => (
                  <span key={t} className="px-2 py-0.5 rounded-full text-[11px] bg-white border border-slate-200 text-slate-700">
                    {t}: <b>{n}</b>
                  </span>
                ))}
            </div>
            {!stats.kaggle_configured && (
              <p className="mt-2 text-[11px] text-amber-700">
                Backend chưa có KAGGLE_USERNAME/KAGGLE_KEY → chỉ dùng được “Tạo lượt thủ công”.
              </p>
            )}
          </div>
        </div>
      )}

      {manualConfig && (
        <div className="p-4 rounded-xl border border-violet-200 bg-violet-50 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-semibold text-violet-900">
              Cấu hình lượt #{manualConfig.RUN_ID}: dán vào ô “0. Cấu hình” của notebook. Token chỉ hiện 1 lần và hết hạn
              sau 24 giờ.
            </p>
            <button type="button" onClick={() => setManualConfig(null)} className="text-violet-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <pre className="text-xs bg-white border border-violet-100 rounded-lg p-3 overflow-x-auto">{configText}</pre>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(configText).then(() => toast.success('Đã copy cấu hình'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-600 text-white cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Copy
          </button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-100">
              <th className="py-2 pr-3">#</th>
              <th className="py-2 pr-3">Trạng thái</th>
              <th className="py-2 pr-3">Tiến độ</th>
              <th className="py-2 pr-3">Dữ liệu</th>
              <th
                className="py-2 pr-3"
                title="Model đã train trên tập TEST: % câu qua validator backend / % câu teacher làm lại ra đúng đáp án"
              >
                Chất lượng (TEST)
              </th>
              <th className="py-2 pr-3">Val loss</th>
              <th className="py-2 pr-3">Thời gian</th>
              <th className="py-2">Liên kết</th>
            </tr>
          </thead>
          <tbody>
            {runs.length === 0 && (
              <tr>
                <td colSpan={8} className="py-6 text-center text-slate-400">
                  {loading ? 'Đang tải...' : 'Chưa có lượt train nào'}
                </td>
              </tr>
            )}
            {runs.map((run) => {
              const ft = run.metrics?.eval?.TEST?.finetuned;
              const base = run.metrics?.eval?.TEST?.base;
              const ds = run.metrics?.dataset;
              const tr = run.metrics?.training;
              return (
                <tr key={run.id} className="border-b border-slate-50 align-top">
                  <td className="py-2.5 pr-3 font-semibold text-slate-800">
                    {run.id}
                    <div className="font-normal text-slate-400">{run.trigger_mode === 'kaggle' ? 'tự động' : 'thủ công'}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold ${STATUS_STYLE[run.status] || ''}`}
                    >
                      {run.status === 'running' && <Loader2 className="w-3 h-3 animate-spin" />}
                      {STATUS_LABEL[run.status] || run.status}
                    </span>
                    {run.installed_at && <div className="mt-1 text-emerald-600">Đã cài vào Ollama</div>}
                  </td>
                  <td className="py-2.5 pr-3 max-w-xs">
                    <div className="font-medium text-slate-700">{run.stage || '—'}</div>
                    <div className="text-slate-500 break-words line-clamp-3" title={run.message || ''}>
                      {run.message}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {ds
                      ? `${ds.train_rows} dòng train (${ds.db_records} DB + ${ds.external_kept} Kaggle)`
                      : run.dataset_count != null
                        ? `${run.dataset_count} câu DB`
                        : '—'}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {ft ? (
                      <>
                        <div>
                          validator: <b>{pct(ft.backend_valid)}</b>{' '}
                          <span className="text-slate-400">(gốc {pct(base?.backend_valid)})</span>
                        </div>
                        <div>
                          teacher: <b>{pct(ft.judge_ok)}</b> <span className="text-slate-400">(gốc {pct(base?.judge_ok)})</span>
                        </div>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {tr ? (
                      <>
                        {tr.best_val_loss}
                        <div className="text-slate-400">step 0: {tr.step0_val_loss}</div>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">
                    <div>Tạo: {fmtDate(run.created_at)}</div>
                    <div>Xong: {fmtDate(run.finished_at)}</div>
                  </td>
                  <td className="py-2.5 space-y-1">
                    {run.kaggle_url && (
                      <a
                        href={run.kaggle_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-indigo-600 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" /> Kaggle
                      </a>
                    )}
                    {run.model_url && (
                      <a
                        href={run.model_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-indigo-600 hover:underline"
                      >
                        <Download className="w-3 h-3" /> GGUF
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default AiTrainingPanel;
