export interface Slice {
  label: string;
  value: number;
  color: string;
}

export const DonutChart = ({ slices, center, sub, size = 190, stacked = false }: { slices: Slice[]; center?: string; sub?: string; size?: number; stacked?: boolean }) => {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = 70;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className={stacked ? 'flex flex-col items-center gap-4' : 'flex flex-col items-center gap-4 sm:flex-row sm:items-center'}>
      <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label="Distribution chart" className="shrink-0">
        <defs>
          <filter id="donut-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle cx="100" cy="100" r={r} fill="none" stroke="#1E2A44" strokeWidth="26" />
        {total > 0 &&
          slices
            .filter((s) => s.value > 0)
            .map((s) => {
              const len = (s.value / total) * c;
              const el = (
                <circle
                  key={s.label}
                  cx="100"
                  cy="100"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="26"
                  strokeDasharray={`${Math.max(0, len - 2)} ${c}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 100 100)"
                  filter="url(#donut-glow)"
                >
                  <title>{`${s.label}: ${s.value}`}</title>
                </circle>
              );
              offset += len;
              return el;
            })}
        {center && (
          <text x="100" y={sub ? 98 : 106} textAnchor="middle" className="fill-slate-50 text-[26px] font-semibold">
            {center}
          </text>
        )}
        {sub && (
          <text x="100" y="120" textAnchor="middle" className="fill-slate-500 text-[11px]">
            {sub}
          </text>
        )}
      </svg>
      <ul className="w-full space-y-1.5 text-xs">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-muted">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color, boxShadow: `0 0 8px ${s.color}` }} />
              {s.label}
            </span>
            <span className="tabular-nums text-ink">
              {s.value}
              <span className="ml-1.5 text-faint">{total ? `${Math.round((s.value / total) * 100)}%` : ''}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
