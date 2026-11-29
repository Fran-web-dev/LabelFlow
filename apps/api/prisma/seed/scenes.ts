import { Canvas, rng, type RGB } from './raster';

export interface SceneObject {
  label: 'car' | 'pedestrian' | 'cyclist' | 'traffic sign' | 'bus';
  box: { x: number; y: number; width: number; height: number };
}
export interface Scene {
  png: Buffer;
  width: number;
  height: number;
  objects: SceneObject[];
}

const W = 640;
const H = 400;
const CAR_COLORS: RGB[] = [[34, 54, 92], [168, 24, 32], [220, 222, 226], [26, 28, 32], [96, 102, 112], [18, 92, 140], [140, 140, 150]];
const SHIRTS: RGB[] = [[200, 60, 60], [40, 90, 170], [230, 190, 60], [60, 140, 90], [240, 240, 240], [120, 60, 140]];

const norm = (x: number, y: number, w: number, h: number) => {
  const x1 = Math.max(0, x);
  const y1 = Math.max(0, y);
  const x2 = Math.min(W, x + w);
  const y2 = Math.min(H, y + h);
  const r = (v: number) => Math.round(v * 10000) / 10000;
  return { x: r(x1 / W), y: r(y1 / H), width: r((x2 - x1) / W), height: r((y2 - y1) / H) };
};

const drawBackground = (c: Canvas, rand: () => number, horizon: number) => {
  for (let y = 0; y < horizon; y++) {
    const t = y / horizon;
    c.rect(0, y, W, 1, [Math.round(120 + 100 * t), Math.round(170 + 70 * t), Math.round(225 + 25 * t)]);
  }
  for (let i = 0; i < 4; i++) {
    const cx = rand() * W;
    const cy = 30 + rand() * 60;
    for (let k = 0; k < 5; k++) c.circle(cx + k * 18, cy + (k % 2) * 6, 16 + rand() * 8, [250, 250, 252], 0.55);
  }
  for (let x = -20; x < W + 20; x += 26 + rand() * 30) {
    const h = 50 + rand() * 60;
    c.rect(x + 10, horizon - h * 0.35, 5, h * 0.35, [80, 60, 40]);
    const g: RGB = [Math.round(40 + rand() * 40), Math.round(100 + rand() * 50), Math.round(40 + rand() * 30)];
    c.circle(x + 12, horizon - h * 0.55, 22 + rand() * 14, g);
    c.circle(x + 2, horizon - h * 0.45, 16 + rand() * 8, [g[0] - 10, g[1] - 15, g[2] - 10] as RGB);
  }
  c.rect(0, horizon - 10, W, 10, [150, 150, 140]);
  c.rect(0, horizon, W, H - horizon, [92, 94, 98]);
  c.polygon([[0, horizon], [W, horizon], [W, horizon + 14], [0, horizon + 14]], [170, 168, 160]);
  for (let x = 20; x < W; x += 90) c.rect(x, horizon + 70, 46, 5, [235, 235, 230]);
  for (let i = 0; i < 6; i++) c.rect(W * 0.42 + i * 22, H - 34, 14, 34, [235, 235, 230], 0.9);
};

const drawCar = (c: Canvas, x: number, y: number, s: number, color: RGB): SceneObject => {
  const w = 120 * s;
  const h = 58 * s;
  c.roundRect(x, y + h * 0.35, w, h * 0.45, 8 * s, color);
  c.roundRect(x + w * 0.18, y, w * 0.6, h * 0.42, 10 * s, color);
  c.roundRect(x + w * 0.23, y + h * 0.07, w * 0.22, h * 0.28, 4 * s, [40, 60, 80]);
  c.roundRect(x + w * 0.5, y + h * 0.07, w * 0.22, h * 0.28, 4 * s, [40, 60, 80]);
  c.rect(x + 3, y + h * 0.48, 8 * s, 5 * s, [250, 220, 120]);
  c.rect(x + w - 10 * s, y + h * 0.48, 8 * s, 5 * s, [200, 40, 40]);
  c.circle(x + w * 0.22, y + h * 0.82, 11 * s, [20, 20, 22]);
  c.circle(x + w * 0.78, y + h * 0.82, 11 * s, [20, 20, 22]);
  c.circle(x + w * 0.22, y + h * 0.82, 5 * s, [150, 150, 155]);
  c.circle(x + w * 0.78, y + h * 0.82, 5 * s, [150, 150, 155]);
  return { label: 'car', box: norm(x, y, w, h * 0.82 + 11 * s) };
};

const drawBus = (c: Canvas, x: number, y: number, s: number): SceneObject => {
  const w = 220 * s;
  const h = 90 * s;
  c.roundRect(x, y, w, h * 0.85, 10 * s, [230, 170, 30]);
  for (let i = 0; i < 6; i++) c.rect(x + 12 * s + i * 34 * s, y + 10 * s, 26 * s, 26 * s, [50, 70, 90]);
  c.rect(x, y + h * 0.55, w, 6 * s, [60, 60, 60]);
  c.circle(x + w * 0.18, y + h * 0.88, 13 * s, [20, 20, 22]);
  c.circle(x + w * 0.82, y + h * 0.88, 13 * s, [20, 20, 22]);
  return { label: 'bus', box: norm(x, y, w, h * 0.88 + 13 * s) };
};

const drawPerson = (c: Canvas, x: number, y: number, s: number, shirt: RGB, rand: () => number): SceneObject => {
  const skin: RGB = rand() > 0.5 ? [224, 180, 140] : [140, 96, 70];
  c.circle(x + 9 * s, y + 7 * s, 7 * s, skin);
  c.circle(x + 9 * s, y + 3 * s, 7 * s, [40, 30, 25], 0.7);
  c.roundRect(x + 1 * s, y + 14 * s, 16 * s, 26 * s, 4 * s, shirt);
  c.rect(x + 3 * s, y + 40 * s, 5 * s, 24 * s, [40, 50, 80]);
  c.rect(x + 10 * s, y + 40 * s, 5 * s, 24 * s, [40, 50, 80]);
  c.rect(x + 2 * s, y + 62 * s, 7 * s, 3 * s, [20, 20, 20]);
  c.rect(x + 9 * s, y + 62 * s, 7 * s, 3 * s, [20, 20, 20]);
  return { label: 'pedestrian', box: norm(x, y - 1, 18 * s, 66 * s) };
};

const drawCyclist = (c: Canvas, x: number, y: number, s: number, shirt: RGB): SceneObject => {
  c.circle(x + 10 * s, y + 52 * s, 12 * s, [30, 30, 30]);
  c.circle(x + 10 * s, y + 52 * s, 9 * s, [92, 94, 98]);
  c.circle(x + 50 * s, y + 52 * s, 12 * s, [30, 30, 30]);
  c.circle(x + 50 * s, y + 52 * s, 9 * s, [92, 94, 98]);
  c.polygon([[x + 10 * s, y + 52 * s], [x + 28 * s, y + 34 * s], [x + 50 * s, y + 52 * s], [x + 30 * s, y + 52 * s]], [180, 30, 40]);
  c.roundRect(x + 22 * s, y + 10 * s, 14 * s, 26 * s, 4 * s, shirt);
  c.circle(x + 30 * s, y + 5 * s, 7 * s, [224, 180, 140]);
  c.circle(x + 30 * s, y + 2 * s, 7 * s, [240, 240, 240], 0.9);
  return { label: 'cyclist', box: norm(x - 2 * s, y - 2 * s, 64 * s, 66 * s) };
};

const drawSign = (c: Canvas, x: number, y: number, s: number): SceneObject => {
  c.rect(x + 13 * s, y + 24 * s, 4 * s, 60 * s, [120, 120, 125]);
  c.polygon([[x + 15 * s, y], [x + 30 * s, y + 15 * s], [x + 15 * s, y + 30 * s], [x, y + 15 * s]], [240, 190, 20]);
  c.polygon([[x + 15 * s, y + 6 * s], [x + 24 * s, y + 15 * s], [x + 15 * s, y + 24 * s], [x + 6 * s, y + 15 * s]], [30, 30, 30], 0.15);
  c.rect(x + 13 * s, y + 9 * s, 4 * s, 9 * s, [30, 30, 30]);
  return { label: 'traffic sign', box: norm(x, y, 30 * s, 30 * s) };
};

export const streetScene = (seed: number, opts: { forceBus?: boolean } = {}): Scene => {
  const rand = rng(seed);
  const c = new Canvas(W, H);
  const horizon = 170 + Math.round(rand() * 30);
  drawBackground(c, rand, horizon);
  const objects: SceneObject[] = [];
  if (rand() > 0.35) objects.push(drawSign(c, 20 + rand() * 560, horizon - 110 - rand() * 20, 0.9 + rand() * 0.4));
  if (opts.forceBus || rand() > 0.75) objects.push(drawBus(c, 40 + rand() * 300, horizon - 40, 0.9 + rand() * 0.2));
  const cars = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < cars; i++) {
    const s = 0.8 + rand() * 0.7;
    objects.push(drawCar(c, rand() * (W - 130 * s), horizon + 10 + rand() * 120, s, CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)] as RGB));
  }
  const people = Math.floor(rand() * 4);
  for (let i = 0; i < people; i++) {
    const s = 0.9 + rand() * 0.8;
    objects.push(drawPerson(c, rand() * (W - 30), horizon - 30 + rand() * 120, s, SHIRTS[Math.floor(rand() * SHIRTS.length)] as RGB, rand));
  }
  if (rand() > 0.6) objects.push(drawCyclist(c, rand() * (W - 80), horizon + 20 + rand() * 90, 1 + rand() * 0.5, SHIRTS[Math.floor(rand() * SHIRTS.length)] as RGB));
  c.noise(rand, 14);
  return { png: c.toBuffer(), width: W, height: H, objects };
};

export const vehicleShot = (seed: number, type: 'sedan' | 'suv' | 'truck' | 'bus'): Buffer => {
  const rand = rng(seed);
  const c = new Canvas(W, H);
  drawBackground(c, rand, 210);
  const color = CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)] as RGB;
  if (type === 'bus') drawBus(c, 120, 170, 1.6);
  else if (type === 'truck') {
    c.roundRect(110, 170, 250, 120, 6, [235, 235, 238]);
    c.roundRect(360, 200, 110, 90, 10, color);
    c.rect(385, 212, 60, 34, [40, 60, 80]);
    for (const wx of [160, 300, 420]) {
      c.circle(wx, 300, 22, [20, 20, 22]);
      c.circle(wx, 300, 9, [150, 150, 155]);
    }
  } else drawCar(c, 150, 190, type === 'suv' ? 2.8 : 2.6, color);
  if (type === 'suv') c.rect(150 + 336 * 0.18, 186, 336 * 0.6, 8, [30, 30, 30]);
  c.noise(rand, 12);
  return c.toBuffer();
};
