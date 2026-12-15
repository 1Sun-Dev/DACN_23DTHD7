import { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ChevronLeft, Loader2, Globe, EyeOff, Trash2, BadgeCheck, AlertTriangle, ExternalLink, HelpCircle } from 'lucide-react';
import Navbar from '../../components/Navbar';
import PartTabs from '../../components/exam/PartTabs';
import ReviewBlock from '../../components/exam/ReviewBlock';
import examSyncApi from '../../services/examSyncApi';
import { buildQuestionBlocks, countByPart, partLabel, partNumber } from '../../utils/examDisplay';

/**
 * Xem trước đề đồng bộ (Admin/Teacher): toàn bộ câu hỏi kèm đáp án, lời giải, transcript, bản dịch,
 * để kiểm tra trước khi xuất bản.
 */
const SyncedExamPreviewPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [exam, setExam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [part, setPart] = useState('all');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await examSyncApi.getSyncedExam(id);
        if (isMounted) {
          setExam(res?.data || null);
          setNotFound(false);
        }
      } catch (err) {
        if (!isMounted) return;
        if (err?.status === 404) setNotFound(true);
        else toast.error(err?.message || 'Không thể tải đề');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [id, reloadKey]);

  const questions = useMemo(() => exam?.questions || [], [exam]);
  const counts = useMemo(() => countByPart(questions), [questions]);
  const blocks = useMemo(() => {
    const filtered = part === 'all' ? questions : questions.filter((q) => partNumber(q.toeic_part) === part);
    return buildQuestionBlocks(filtered);
  }, [questions, part]);

  const stats = useMemo(
    () => ({
      noExplanation: questions.filter((q) => !q.explanation_vi).length,
      groups: new Set(questions.map((q) => q.group_id).filter(Boolean)).size
    }),
    [questions]
  );

  const runAction = async (action) => {
    const confirmText = {
      publish: 'Xuất bản đề này? Học viên sẽ thấy và làm được đề.',
      unpublish: 'Gỡ xuất bản đề này?',
      dismiss: 'Bỏ đánh dấu "nguồn thay đổi" và giữ nguyên bản hiện tại?',
      delete: 'Xóa đề nháp này? Câu hỏi chỉ thuộc đề này cũng bị xóa. Không hoàn tác được.'
    }[action];
    if (!window.confirm(confirmText)) return;
    const call = {
      publish: examSyncApi.publishSyncedExam,
      unpublish: examSyncApi.unpublishSyncedExam,
      dismiss: examSyncApi.dismissSourceChange,
      delete: examSyncApi.deleteSyncedExam
    }[action];

    setBusy(true);
    try {
      const res = await call(id);
      toast.success(res?.message || 'Đã cập nhật');
      if (action === 'delete') {
        navigate('/admin/exam-sync', { replace: true });
        return;
      }
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast.error(err?.message || 'Thao tác thất bại');
    } finally {
      setBusy(false);
    }
  };

  const btn = 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition cursor-pointer disabled:opacity-50';

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Link to="/admin/exam-sync" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600">
          <ChevronLeft className="w-4 h-4" /> Quản lý đồng bộ đề thi
        </Link>

        {loading && !exam ? (
          <div className="py-24 flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" /> Đang tải đề...
          </div>
        ) : notFound || !exam ? (
          <div className="py-24 flex flex-col items-center gap-3 text-slate-500">
            <HelpCircle className="w-10 h-10 text-slate-300" />
            <span className="font-semibold text-slate-700">Không tìm thấy đề đồng bộ #{id}</span>
          </div>
        ) : (
          <>
            <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {exam.is_published ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                        <Globe className="w-3 h-3" /> Đã xuất bản
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">Nháp</span>
                    )}
                    <span className="text-xs font-mono text-slate-500">
                      #{exam.id} &middot; {exam.source_exam_id}
                    </span>
                  </div>
                  <h1 className="text-xl font-bold text-slate-900">{exam.title}</h1>
                  <p className="text-sm text-slate-500">
                    {questions.length} câu &middot; {stats.groups} nhóm câu &middot; {exam.duration_minutes} phút
                    {stats.noExplanation > 0 && <span className="text-amber-700"> &middot; {stats.noExplanation} câu chưa có lời giải</span>}
                  </p>
                  {exam.source_url && (
                    <a href={exam.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline">
                      <ExternalLink className="w-3 h-3" /> Đề gốc
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {exam.is_published ? (
                    <button type="button" disabled={busy} onClick={() => runAction('unpublish')} className={`${btn} bg-amber-50 text-amber-800 hover:bg-amber-100`}>
                      <EyeOff className="w-4 h-4" /> Gỡ xuất bản
                    </button>
                  ) : (
                    <>
                      <button type="button" disabled={busy} onClick={() => runAction('publish')} className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}>
                        <Globe className="w-4 h-4" /> Xuất bản
                      </button>
                      <button type="button" disabled={busy} onClick={() => runAction('delete')} className={`${btn} bg-rose-50 text-rose-700 hover:bg-rose-100`}>
                        <Trash2 className="w-4 h-4" /> Xóa
                      </button>
                    </>
                  )}
                </div>
              </div>

              {exam.source_checksum_changed_at && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-violet-50 border border-violet-200 rounded-xl p-3.5 text-sm text-violet-900">
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Nội dung đề gốc đã thay đổi so với bản đang lưu (phát hiện {new Date(exam.source_checksum_changed_at).toLocaleString('vi-VN')}).
                    Muốn lấy bản mới: xóa đề này (nếu chưa xuất bản) rồi nhập lại.
                  </span>
                  <button type="button" disabled={busy} onClick={() => runAction('dismiss')} className={`${btn} bg-white text-violet-700 border border-violet-200 hover:bg-violet-100 shrink-0`}>
                    <BadgeCheck className="w-4 h-4" /> Giữ bản hiện tại
                  </button>
                </div>
              )}
            </section>

            <div className="sticky top-16 z-20 bg-slate-50/95 backdrop-blur-xs py-2">
              <PartTabs counts={counts} value={part} onChange={setPart} />
            </div>

            <div className="space-y-5">
              {blocks.map((block, i) => {
                const showPartHeader = i === 0 || blocks[i - 1].part !== block.part;
                return (
                  <div key={block.key} className="space-y-3">
                    {showPartHeader && <h2 className="text-base font-bold text-slate-900 pt-2">{partLabel(block.part)}</h2>}
                    <ReviewBlock block={block} />
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default SyncedExamPreviewPage;
