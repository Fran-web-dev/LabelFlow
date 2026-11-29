import { useId, useMemo, useState } from 'react';
import { useWidth } from './useWidth';

export interface Series {
  key: string;
  label: string;
  color: string;
}

const smooth = (pts: [number, number][]): string => {
  if (pts.length === 0) return '';
  const first = pts[0] as [number, number];
  let d = `M${first[0]},${first[1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1] as [number, number];
    const [x1, y1] = pts[i] as [number, number];
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  return d;
};

const niceMax = (v: number) => {
  if (v <= 4) return 4;
  const mag = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / mag) * mag;
};

/** Smooth area chart with a glowing stroke, used for activity over time. */
export const AreaChart = <T extends { date: string }>({ data, series, height = 220 }: { data: T[]; series: Series[]; height?: number }) => {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const W = width;
  const H = height;
  const pad = { l: 34, r: 8, t: 10, b: 24 };
  const value = (row: T, key: string) => Number((row as Record<string, unknown>)[key] ?? 0);
  const max = niceMax(Math.max(1, ...data.flatMap((r) => series.map((s) => value(r, s.key)))));
  const x = (i: number) => pad.l + (data.length <= 1 ? 0 : (i / (data.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));
  const labelEvery = Math.max(1, Math.ceil(data.length / 7));
  const paths = useMemo(
    () => series.map((s) => ({ s, line: smooth(data.map((r, i) => [x(i), y(value(r, s.key))])) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, series, max, W],
  );
  const hoverRow = hover !== null ? data[hover] : undefined;

  return (
    <div ref={ref} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img" aria-label="Activity chart" onMouseLeave={() => setHover(null)}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.45" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
          <filter id={`${id}-glow`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#1E2A44" strokeDasharray="3 4" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[10px]">
              {t}
            </text>
          </g>
        ))}
        {data.map((r, i) =>
          i % labelEvery === 0 || i === data.length - 1 ? (
            <text key={r.date} x={x(i)} y={H - 6} textAnchor="middle" className="fill-slate-500 text-[10px]">
              {new Date(`${r.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </text>
          ) : null,
        )}
        {paths.map(({ s, line }) => (
          <g key={s.key}>
            <path d={`${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id}-${s.key})`} />
            <path d={line} fill="none" stroke={s.color} strokeWidth="2.2" filter={`url(#${id}-glow)`} />
          </g>
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="#38BDF8" strokeOpacity="0.35" />}
        {data.map((r, i) => (
          <rect key={r.date} x={x(i) - (W / data.length) / 2} y={0} width={W / data.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hoverRow && hover !== null && (
        <div
          className="pointer-events-none absolute top-2 rounded-lg border border-line-strong bg-surface/95 px-3 py-2 text-xs shadow-panel"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > data.length / 2 ? '-105%' : '5%'})` }}
        >
          <p className="mb-1 font-medium">{new Date(`${hoverRow.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</p>
          {series.map((s) => (
            <p key={s.key} className="flex items-center gap-2 text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}: <span className="tabular-nums text-ink">{value(hoverRow, s.key)}</span>
            </p>
          ))}
        </div>
      )}
      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
