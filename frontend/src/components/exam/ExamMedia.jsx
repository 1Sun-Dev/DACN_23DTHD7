import { Volume2, ChevronDown } from 'lucide-react';
import { getFullMediaUrl } from '../../utils/audioUtils';

/** Trình phát audio cho câu/nhóm câu nghe (Part 1–4) */
export const AudioBlock = ({ src, label, compact = false }) => {
  if (!src) return null;
  return (
    <div
      className={`bg-blue-50/70 border border-blue-200 rounded-2xl flex items-center gap-3 ${
        compact ? 'p-2' : 'p-3'
      }`}
    >
      <Volume2 className="w-5 h-5 text-blue-600 shrink-0" />
      {label && <span className="text-xs font-semibold text-blue-800 shrink-0">{label}</span>}
      <audio controls preload="none" src={getFullMediaUrl(src)} className="w-full h-8">
        Trình duyệt không hỗ trợ phát âm thanh.
      </audio>
    </div>
  );
};

/** Ảnh của câu (Part 1) hoặc của nhóm (biểu đồ Part 3/4, ảnh đề Part 7) */
export const ImageGallery = ({ urls = [], alt = 'Hình minh họa đề thi' }) => {
  const list = (urls || []).filter(Boolean);
  if (list.length === 0) return null;
  return (
    <div className="space-y-3">
      {list.map((url, i) => (
        <a key={`${url}-${i}`} href={getFullMediaUrl(url)} target="_blank" rel="noreferrer" className="block">
          <img
            src={getFullMediaUrl(url)}
            alt={list.length > 1 ? `${alt} ${i + 1}` : alt}
            loading="lazy"
            className="max-h-[480px] w-auto max-w-full mx-auto rounded-xl border border-slate-200 bg-white"
          />
        </a>
      ))}
    </div>
  );
};

/**
 * Đoạn văn Part 6/7. HTML đã được backend làm sạch theo allowlist khi nhập
 * (backend/src/utils/htmlSanitizer.js: bỏ script/style/iframe, thuộc tính on*, URL không phải http/https).
 */
export const PassageHtml = ({ html, className = '' }) => {
  if (!html) return null;
  return <div className={`exam-passage ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
};

const TONES = {
  slate: 'bg-slate-50 border-slate-200 text-slate-800',
  amber: 'bg-amber-50/70 border-amber-200 text-amber-900',
  violet: 'bg-violet-50/70 border-violet-200 text-violet-900',
  emerald: 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
};

/** Khối thu gọn được (transcript, bản dịch, lời giải) */
export const RevealBox = ({ title, icon: Icon, tone = 'slate', defaultOpen = false, children }) => (
  <details open={defaultOpen} className={`group border rounded-xl text-xs ${TONES[tone] || TONES.slate}`}>
    <summary className="cursor-pointer select-none list-none flex items-center justify-between gap-2 px-3.5 py-2.5 font-bold">
      <span className="flex items-center gap-1.5">
        {Icon && <Icon className="w-3.5 h-3.5" />}
        {title}
      </span>
      <ChevronDown className="w-4 h-4 transition group-open:rotate-180" />
    </summary>
    <div className="px-3.5 pb-3.5 text-slate-700 leading-relaxed whitespace-pre-line">{children}</div>
  </details>
);
