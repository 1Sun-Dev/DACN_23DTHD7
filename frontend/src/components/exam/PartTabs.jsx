/**
 * Thanh lọc theo Part: "Tất cả" + các Part có trong đề.
 * @param {{ counts: Record<number, number>, value: number|'all', onChange: (v) => void }} props
 */
const PartTabs = ({ counts, value, onChange, extra }) => {
  const parts = Object.keys(counts || {})
    .map(Number)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const total = Object.values(counts || {}).reduce((s, n) => s + n, 0);
  const btn = (active) =>
    `px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto">
      <button type="button" className={btn(value === 'all')} onClick={() => onChange('all')}>
        Tất cả ({total})
      </button>
      {parts.map((p) => (
        <button key={p} type="button" className={btn(value === p)} onClick={() => onChange(p)}>
          Part {p} ({counts[p]})
        </button>
      ))}
      {extra}
    </div>
  );
};

export default PartTabs;
