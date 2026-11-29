import { PNG } from 'pngjs';

export type RGB = [number, number, number];

export const rng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export class Canvas {
  readonly png: PNG;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.png = new PNG({ width, height });
  }

  px(x: number, y: number, [r, g, b]: RGB, a = 1) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (this.width * Math.floor(y) + Math.floor(x)) << 2;
    const d = this.png.data;
    d[i] = Math.round((d[i] ?? 0) * (1 - a) + r * a);
    d[i + 1] = Math.round((d[i + 1] ?? 0) * (1 - a) + g * a);
    d[i + 2] = Math.round((d[i + 2] ?? 0) * (1 - a) + b * a);
    d[i + 3] = 255;
  }

  rect(x: number, y: number, w: number, h: number, c: RGB, a = 1) {
    for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(this.height, y + h); yy++)
      for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(this.width, x + w); xx++) this.px(xx, yy, c, a);
  }

  roundRect(x: number, y: number, w: number, h: number, r: number, c: RGB, a = 1) {
    for (let yy = Math.floor(y); yy < y + h; yy++)
      for (let xx = Math.floor(x); xx < x + w; xx++) {
        const dx = Math.max(x + r - xx, 0, xx - (x + w - r));
        const dy = Math.max(y + r - yy, 0, yy - (y + h - r));
        if (dx * dx + dy * dy <= r * r) this.px(xx, yy, c, a);
      }
  }

  circle(cx: number, cy: number, r: number, c: RGB, a = 1) {
    for (let yy = Math.floor(cy - r); yy <= cy + r; yy++)
      for (let xx = Math.floor(cx - r); xx <= cx + r; xx++)
        if ((xx - cx) ** 2 + (yy - cy) ** 2 <= r * r) this.px(xx, yy, c, a);
  }

  polygon(points: [number, number][], c: RGB, a = 1) {
    const ys = points.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const xs: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i] as [number, number];
        const [x2, y2] = points[(i + 1) % points.length] as [number, number];
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) this.rect(xs[k] as number, y, (xs[k + 1] as number) - (xs[k] as number), 1, c, a);
    }
  }

  noise(rand: () => number, amount: number) {
    const d = this.png.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rand() - 0.5) * amount;
      d[i] = Math.max(0, Math.min(255, (d[i] ?? 0) + n));
      d[i + 1] = Math.max(0, Math.min(255, (d[i + 1] ?? 0) + n));
      d[i + 2] = Math.max(0, Math.min(255, (d[i + 2] ?? 0) + n));
    }
  }

  toBuffer(): Buffer {
    return PNG.sync.write(this.png);
  }
}
