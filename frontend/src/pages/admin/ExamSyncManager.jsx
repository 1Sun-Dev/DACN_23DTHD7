import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  RefreshCw,
  CloudDownload,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Info
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import examSyncApi from '../../services/examSyncApi';

const STATUS_BADGE = {
  DOWNLOADED: {
    label: 'DOWNLOADED',
    className: 'bg-emerald-100 text-emerald-700 border-emerald-200'
  },
  PARTIAL: {
    label: 'PARTIAL',
    className: 'bg-amber-100 text-amber-800 border-amber-200'
  },
  CHANGED: {
    label: 'CHANGED',
    className: 'bg-violet-100 text-violet-700 border-violet-200'
  },
  NO_UPDATE: {
    label: 'NO_UPDATE',
    className: 'bg-blue-100 text-blue-700 border-blue-200'
  },
  FAILED: {
    label: 'FAILED',
    className: 'bg-rose-100 text-rose-700 border-rose-200'
  }
};

const ExamSyncManager = () => {
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [logsReloadKey, setLogsReloadKey] = useState(0);

  useEffect(() => {
    let isMounted = true;

    const loadLogs = async () => {
      setLoadingLogs(true);
      try {
        const res = await examSyncApi.getExamSyncLogs(30);
        if (isMounted) setLogs(res?.data || []);
      } catch (err) {
        if (isMounted) toast.error(err?.message || 'Không thể tải lịch sử đồng bộ đề thi');
      } finally {
        if (isMounted) setLoadingLogs(false);
      }
    };

    loadLogs();
    return () => {
      isMounted = false;
    };
  }, [logsReloadKey]);

  const fetchLogs = () => setLogsReloadKey((k) => k + 1);

  const handleTriggerSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await examSyncApi.triggerExamSync();
      const data = res?.data || {};
      if (data.status === 'DOWNLOADED' || data.status === 'PARTIAL') {
        toast.success(res?.message || `Đã nhập ${data.newExamsCount || 0} đề nháp`);
      } else {
        toast.success(res?.message || 'Không có đề thi mới từ nguồn');
      }
    } catch (err) {
      toast.error(err?.message || 'Đồng bộ đề thi thất bại');
    } finally {
      setSyncing(false);
      fetchLogs();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl shrink-0">
              <CloudDownload className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Quản lý Đồng bộ Đề thi Tự động (Auto-Sync Exam)
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Kiểm tra nguồn đề thi từ xa, chống trùng lặp bằng SHA-256 và theo dõi lịch sử đồng bộ.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={fetchLogs}
              disabled={loadingLogs}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loadingLogs ? 'animate-spin' : ''}`} />
              Làm mới
            </button>

            <button
              type="button"
              onClick={handleTriggerSync}
              disabled={syncing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition cursor-pointer disabled:bg-slate-300 disabled:cursor-not-allowed"
            >
              {syncing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang kiểm tra nguồn...
                </>
              ) : (
                <>
                  <CloudDownload className="w-4 h-4" />
                  Kiểm tra &amp; Đồng bộ đề mới ngay
                </>
              )}
            </button>
          </div>
        </section>

        {/* Bảng lịch sử exam_sync_logs */}
        <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              <h2 className="text-base font-bold text-slate-900">Lịch sử kiểm tra (exam_sync_logs)</h2>
            </div>
            <span className="text-xs text-slate-500 font-medium">{logs.length} bản ghi gần nhất</span>
          </div>

          {loadingLogs ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              Đang tải lịch sử đồng bộ...
            </div>
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm flex flex-col items-center gap-2">
              <Info className="w-6 h-6 text-slate-400" />
              Chưa có lịch sử đồng bộ nào. Hãy bấm &ldquo;Kiểm tra &amp; Đồng bộ đề mới ngay&rdquo;.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="px-5 py-3">Thời gian chạy</th>
                    <th className="px-5 py-3">Nguồn</th>
                    <th className="px-5 py-3">Trạng thái</th>
                    <th className="px-5 py-3 text-center">Số đề mới</th>
                    <th className="px-5 py-3">Latest Remote ID</th>
                    <th className="px-5 py-3 text-right">Thời lượng</th>
                    <th className="px-5 py-3">Ghi chú lỗi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {logs.map((log) => {
                    const badge = STATUS_BADGE[log.status] || {
                      label: log.status,
                      className: 'bg-slate-100 text-slate-700 border-slate-200'
                    };

                    return (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 text-slate-700 whitespace-nowrap">
                          {new Date(log.checked_at).toLocaleString('vi-VN')}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 font-mono text-xs">
                          {log.source_name}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.className}`}
                          >
                            {log.status === 'DOWNLOADED' && <CheckCircle2 className="w-3 h-3" />}
                            {log.status === 'FAILED' && <AlertCircle className="w-3 h-3" />}
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-center font-bold text-slate-900">
                          {log.new_exams_count ?? 0}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 font-mono text-xs">
                          {log.latest_remote_id || '-'}
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-600 whitespace-nowrap">
                          {log.execution_time_ms} ms
                        </td>
                        <td className="px-5 py-3.5 text-rose-600 text-xs max-w-xs truncate" title={log.error_message || ''}>
                          {log.error_message || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default ExamSyncManager;
