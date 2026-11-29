import { useState } from 'react';
import { useWidth } from './useWidth';

export interface Bar {
  label: string;
  value: number;
  color?: string;
  hint?: string;
}

/** Outlined, glowing bars in the style of the dashboard reference. */
export const BarChart = ({ bars, height = 200 }: { bars: Bar[]; height?: number }) => {
  const [hover, setHover] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const W = width;
  const H = height;
  const pad = { l: 34, r: 8, t: 12, b: 34 };
  const rawMax = Math.max(1, ...bars.map((b) => b.value));
  const mag = 10 ** Math.floor(Math.log10(rawMax));
  const max = rawMax <= 4 ? 4 : Math.ceil(rawMax / mag) * mag;
  const slot = (W - pad.l - pad.r) / Math.max(1, bars.length);
  const bw = Math.min(26, slot * 0.55);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));

  return (
    <div ref={ref} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img" aria-label="Bar chart">
        <defs>
          <filter id="bar-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.2" result="b" />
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
        {bars.map((b, i) => {
          const cx = pad.l + slot * i + slot / 2;
          const color = b.color ?? '#38BDF8';
          const top = y(b.value);
          return (
            <g key={`${b.label}-${i}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={cx - slot / 2} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
              <rect
                x={cx - bw / 2}
                y={top}
                width={bw}
                height={Math.max(1, y(0) - top)}
                rx="2"
                fill={color}
                fillOpacity={hover === i ? 0.35 : 0.14}
                stroke={color}
                strokeWidth="1.6"
                filter="url(#bar-glow)"
              />
              <text x={cx} y={H - 18} textAnchor="middle" className="fill-slate-400 text-[10px]">
                {b.label.length > Math.max(4, Math.floor(slot / 7)) ? `${b.label.slice(0, Math.max(3, Math.floor(slot / 7) - 1))}…` : b.label}
              </text>
            </g>
          );
        })}
      </svg>
      {hover !== null && bars[hover] && (
        <div
          className="pointer-events-none absolute top-1 rounded-lg border border-line-strong bg-surface/95 px-3 py-2 text-xs shadow-panel"
          style={{ left: `${((pad.l + slot * hover + slot / 2) / W) * 100}%`, transform: 'translateX(-50%)' }}
        >
          <p className="font-medium">{bars[hover]?.label}</p>
          <p className="text-muted">
            <span className="tabular-nums text-ink">{bars[hover]?.value}</span> {bars[hover]?.hint ?? ''}
          </p>
        </div>
      )}
    </div>
  );
};
