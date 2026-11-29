import type { BBox } from './schemas';

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const round = (v: number): number => Math.round(v * 1e6) / 1e6;

export const normalizeBox = (box: BBox): BBox => {
  const x1 = clamp01(Math.min(box.x, box.x + box.width));
  const y1 = clamp01(Math.min(box.y, box.y + box.height));
  const x2 = clamp01(Math.max(box.x, box.x + box.width));
  const y2 = clamp01(Math.max(box.y, box.y + box.height));
  return { x: round(x1), y: round(y1), width: round(x2 - x1), height: round(y2 - y1) };
};

export const boxFromPoints = (ax: number, ay: number, bx: number, by: number): BBox =>
  normalizeBox({ x: ax, y: ay, width: bx - ax, height: by - ay });

export const toPixels = (box: BBox, w: number, h: number) => ({
  x: box.x * w,
  y: box.y * h,
  width: box.width * w,
  height: box.height * h,
});

export const toBboxArray = (box: BBox): [number, number, number, number] => [box.x, box.y, box.width, box.height];

export interface TextSegment {
  start: number;
  end: number;
  text: string;
  spanIds: string[];
}

export const segmentText = (text: string, spans: { id: string; start: number; end: number }[]): TextSegment[] => {
  const cuts = new Set<number>([0, text.length]);
  for (const s of spans) {
    if (s.start >= 0 && s.end <= text.length && s.end > s.start) {
      cuts.add(s.start);
      cuts.add(s.end);
    }
  }
  const points = [...cuts].sort((a, b) => a - b);
  const segments: TextSegment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i] as number;
    const end = points[i + 1] as number;
    if (end <= start) continue;
    segments.push({
      start,
      end,
      text: text.slice(start, end),
      spanIds: spans.filter((s) => s.start <= start && s.end >= end).map((s) => s.id),
    });
  }
  return segments;
};
