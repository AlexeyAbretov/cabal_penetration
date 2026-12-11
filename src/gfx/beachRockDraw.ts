import { palette } from '../palette';
import { hash, inkOutline, Pix } from './pix';

type Oval = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
};

/**
 * Большой пляжный камень. Подошва широкая и плоская,
 * сверху два скруглённых горба и седло между ними.
 * Свет сверху слева. Низ садится в песок.
 * 0 — целый. 1 — трещины и скол. 2 — выбит бок.
 * seed меняет, какой горб выше.
 */
export function paintBeachRock(
  w: number,
  h: number,
  stage: number,
  seed: number,
): Pix {
  const pix = new Pix(w, h);
  const oval = beachOval(w, h, seed);
  const flip = hash(seed, 8) % 2 === 0 ? 1 : -1;
  fillStone(pix, oval.cx, oval.cy, oval.rx, oval.ry, seed);
  if (stage >= 1) {
    fissure(pix, oval, seed, flip, HAIRLINE);
    fissure(pix, oval, seed, flip, SPLIT);
    chip(pix, oval, flip, 0.12, -0.9, 0.22);
  }
  if (stage >= 2) {
    fissure(pix, oval, seed, flip, SHOULDER);
    chip(pix, oval, flip, 0.96, -0.02, 0.4);
  }
  inkOutline(pix, palette.line);
  return pix;
}

/**
 * Тот же камень в том же кадре. Шапка сбита по горбам,
 * подошва и бока остаются. Верх кадра пустой.
 */
export function paintBeachRockRuin(w: number, h: number, seed: number): Pix {
  const pix = new Pix(w, h);
  const oval = beachOval(w, h, seed);
  const flip = hash(seed, 8) % 2 === 0 ? 1 : -1;
  fillStone(pix, oval.cx, oval.cy, oval.rx, oval.ry, seed);
  fissure(pix, oval, seed, flip, HAIRLINE);
  fissure(pix, oval, seed, flip, SPLIT);
  shearCrown(pix, oval, seed);
  inkOutline(pix, palette.line);
  return pix;
}

/**
 * Овал в пикселях кадра. Низ касается последнего ряда,
 * верх оставляет место контуру.
 */
export function beachOval(w: number, h: number, seed: number): Oval {
  const shift = (hash(seed, 3) % 11) - 5;
  const fat = ((hash(seed, 4) % 9) - 2) * 0.012;
  const tall = ((hash(seed, 5) % 7) - 3) * 0.016;
  const rx = Math.max(3, Math.min(w * (0.42 + fat), w / 2 - 2));
  const ry = Math.max(3, Math.min(h * (0.44 + tall), (h - 3) / 2));
  const cx = Math.min(w - rx - 1.5, Math.max(rx + 1.5, w * 0.5 + shift));
  const cy = h - 1 - ry;
  return { cx, cy, rx, ry };
}

/** Попадание по телу оката. Координаты — пиксели кадра, ноль слева сверху. */
export function beachContains(
  w: number,
  h: number,
  seed: number,
  x: number,
  y: number,
): boolean {
  const oval = beachOval(w, h, seed);
  return insideOval(x, y, oval.cx, oval.cy, oval.rx, oval.ry, seed);
}

/**
 * Плотное тело кучи после слома. Тот же срез шапки, что рисует shearCrown.
 */
export function beachRuinContains(
  w: number,
  h: number,
  seed: number,
  x: number,
  y: number,
): boolean {
  if (x < 0 || y < 0 || x >= w || y >= h) {
    return false;
  }
  const oval = beachOval(w, h, seed);
  const cut = ruinCutY(Math.floor(x), h, oval, seed);
  if (cut < 0 || y + 0.5 < cut) {
    return false;
  }
  return insideOval(x, y, oval.cx, oval.cy, oval.rx, oval.ry, seed);
}

/** Насколько подошва расплющена. Больше — шире пятно у песка. */
const SOLE_BEND = 2.7;

type Cover = {
  lx: number;
  ly: number;
  edge: number;
};

/**
 * Два горба на шапке: x и ширина высокого, x и ширина низкого.
 * Между ними седло. Бока шапки остаются круглыми.
 */
const PEAKS: readonly (readonly [number, number, number, number])[] = [
  [-0.36, 0.4, 0.38, 0.32],
  [0.32, 0.38, -0.36, 0.34],
  [-0.06, 0.36, 0.4, 0.26],
];

/** Насколько седло ниже высокой шапки, доля вертикального радиуса. */
const SADDLE = 0.32;

const HAIRLINE: readonly (readonly [number, number])[] = [
  [0.04, -0.62],
  [-0.06, -0.28],
  [0.1, 0.08],
  [-0.02, 0.4],
];

const SPLIT: readonly (readonly [number, number])[] = [
  [-0.42, -0.35],
  [-0.34, -0.02],
  [-0.46, 0.28],
];

const SHOULDER: readonly (readonly [number, number])[] = [
  [0.46, -0.48],
  [0.58, -0.16],
  [0.4, 0.12],
];

function fillStone(
  pix: Pix,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
): void {
  if (rx <= 0 || ry <= 0) {
    return;
  }
  const x0 = Math.max(0, Math.floor(cx - rx * 1.06));
  const x1 = Math.min(pix.w - 1, Math.ceil(cx + rx * 1.06));
  const y0 = Math.max(0, Math.floor(cy - ry * 1.06));
  const y1 = Math.min(pix.h - 1, Math.ceil(cy + ry * 1.06));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const hit = sample(x, y, cx, cy, rx, ry, seed);
      if (!hit) {
        continue;
      }
      pix.px(x, y, tone(hit.nx, hit.ny, hit.edge, x, y, seed, hit.fold));
    }
  }
}

function insideOval(
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
): boolean {
  return sample(x, y, cx, cy, rx, ry, seed) !== null;
}

function sample(
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
): { nx: number; ny: number; edge: number; fold: boolean } | null {
  if (rx <= 0 || ry <= 0) {
    return null;
  }
  const nx = (x + 0.5 - cx) / rx;
  const ny = (y + 0.5 - cy) / ry;
  const ang = Math.atan2(ny, nx);
  const best = stoneCover(nx, ny, ang, seed);
  if (!best) {
    return null;
  }
  return {
    nx: best.lx,
    ny: best.ly,
    edge: best.edge,
    fold: onLedge(nx, ny, seed),
  };
}

/**
 * Сбивает шапку вдоль уже нарисованного верха.
 * Высокий горб теряет немного, седло — больше. Полка не появляется.
 */
function ruinCutY(x: number, h: number, oval: Oval, seed: number): number {
  let roof = -1;
  for (let y = 0; y < h; y += 1) {
    if (insideOval(x, y, oval.cx, oval.cy, oval.rx, oval.ry, seed)) {
      roof = y;
      break;
    }
  }
  if (roof < 0) {
    return -1;
  }
  const nx = (x + 0.5 - oval.cx) / Math.max(1, oval.rx);
  const crest = crestAt(nx, seed);
  const lose = h * (0.28 - crest * 0.2);
  const jag = (hash(x + seed, 4) % 3) - 1;
  return Math.min(h - 6, Math.max(roof, Math.round(roof + lose + jag)));
}

function shearCrown(pix: Pix, oval: Oval, seed: number): void {
  const cutAt = new Int16Array(pix.w);
  for (let x = 0; x < pix.w; x += 1) {
    const cut = ruinCutY(x, pix.h, oval, seed);
    if (cut < 0) {
      continue;
    }
    cutAt[x] = cut;
    for (let y = 0; y < cut; y += 1) {
      pix.erase(x, y);
    }
  }
  for (let x = 0; x < pix.w; x += 1) {
    const top = cutAt[x] ?? 0;
    for (let row = top; row < top + 2; row += 1) {
      if (!opaque(pix, x, row)) {
        continue;
      }
      const color = hash(x, row) % 3 === 0 ? palette.line : palette.stoneBand;
      pix.px(x, row, color);
    }
  }
}

/**
 * Низ держит ширину почти до песка и сходится только у подошвы.
 * Верх — круглая шапка с двумя горбами и седлом между ними.
 */
function stoneCover(
  nx: number,
  ny: number,
  ang: number,
  seed: number,
): Cover | null {
  const ax = Math.abs(nx);
  if (ny >= 0) {
    const limit = soleHalf(ny, ang, seed);
    if (limit <= 0 || ax > limit) {
      return null;
    }
    const ly = Math.pow(ny, 1.55);
    return { lx: nx / limit, ly, edge: Math.max(ax / limit, ly) };
  }
  if (ax * ax + ny * ny > 1 || ny < roof(nx, seed)) {
    return null;
  }
  const edge = Math.min(1, Math.hypot(nx, ny));
  return { lx: nx, ly: ny * 0.65, edge };
}

/**
 * Линия верха. На горбе совпадает с кругом, в седле опускается.
 * К бокам перепад сходит на нет.
 */
function roof(nx: number, seed: number): number {
  const ax = Math.abs(nx);
  const circle = -Math.sqrt(Math.max(0, 1 - Math.min(1, ax * ax)));
  const crown = Math.pow(Math.max(0, -circle), 1.15);
  const drop = (1 - crestAt(nx, seed)) * SADDLE * crown;
  return circle + drop;
}

/** 1 на высоком горбе, меньше на низком, 0 в седле. */
function crestAt(nx: number, seed: number): number {
  const flip = hash(seed, 9) % 2 === 0 ? 1 : -1;
  const pick = hash(seed, 10) % 3;
  const peaks = PEAKS[pick] ?? PEAKS[0];
  const x = nx * flip;
  const high = bell(x, peaks[0], peaks[1]);
  const low = bell(x, peaks[2], peaks[3]) * 0.72;
  return Math.max(high, low);
}

/** Горб: 1 в середине, 0 за краями, сверху без острия. */
function bell(x: number, center: number, width: number): number {
  if (width <= 0) {
    return 0;
  }
  const d = Math.abs(x - center) / width;
  if (d >= 1) {
    return 0;
  }
  return 0.5 + 0.5 * Math.cos(d * Math.PI);
}

/** Тёмная полоса там, где шапка круто падает в седло. */
function onLedge(nx: number, ny: number, seed: number): boolean {
  const depth = ny - roof(nx, seed);
  if (depth < 0 || depth > 0.07) {
    return false;
  }
  return roofSlope(nx, seed) > 0.14;
}

function roofSlope(nx: number, seed: number): number {
  const left = roof(nx - 0.045, seed);
  const right = roof(nx + 0.045, seed);
  return Math.abs(right - left);
}

/** Полуширина подошвы. ny: 0 у середины, 1 на песке. */
function soleHalf(ny: number, ang: number, seed: number): number {
  const f = Math.pow(Math.min(1, ny), SOLE_BEND);
  const half = Math.sqrt(Math.max(0, 1 - f * f));
  const side = (1 - ny) * Math.sin(ang * 2 + seed * 0.17) * 0.012;
  return half * (1 + side);
}

/**
 * Свет сверху слева. Склон седла темнее.
 * Подошва смотрит на нас и темнеет только у песка.
 */
function tone(
  nx: number,
  ny: number,
  edge: number,
  x: number,
  y: number,
  seed: number,
  fold: boolean,
): number {
  const len = Math.hypot(nx, ny);
  const z = Math.sqrt(Math.max(0, 1 - edge * edge));
  const nxp = len > 0 ? (nx / len) * edge : 0;
  const nyp = len > 0 ? (ny / len) * edge : 0;
  const lit = -nxp * 0.5 - nyp * 0.58 + z * 0.62;
  const n = hash(x + seed, y);
  const speck = n % 11 === 0;
  const fleck = n % 23 === 0;
  if (fold) {
    return speck ? palette.cliffDark : palette.stoneBand;
  }
  if (edge > 0.92 && lit < 0.05) {
    return speck ? palette.cliffDark : palette.stoneBand;
  }
  if (edge > 0.9 && lit > 0.35) {
    return speck ? palette.cream : palette.creamLite;
  }
  if (lit > 0.78 && edge < 0.75) {
    return speck ? palette.cream : palette.creamLite;
  }
  if (lit > 0.45) {
    if (fleck) {
      return palette.creamDark;
    }
    return speck ? palette.pebble : palette.stoneLite;
  }
  if (lit > 0.12) {
    if (fleck) {
      return palette.mortar;
    }
    return speck ? palette.stoneLite : palette.stone;
  }
  if (lit > -0.28) {
    return speck ? palette.stoneBand : palette.pebble;
  }
  return speck ? palette.cliffDark : palette.stoneBand;
}

function fissure(
  pix: Pix,
  oval: Oval,
  seed: number,
  flip: number,
  pts: readonly (readonly [number, number])[],
): void {
  const pixels: [number, number][] = pts.map(([nx, ny]) => [
    oval.cx + nx * flip * oval.rx,
    oval.cy + ny * oval.ry,
  ]);
  walk(pixels, (x, y) => {
    if (!opaque(pix, x, y)) {
      return;
    }
    const jag = (hash(x + seed, y) % 3) - 1;
    const xx = x + jag;
    if (!opaque(pix, xx, y)) {
      return;
    }
    pix.px(xx, y, palette.line);
    if (opaque(pix, xx, y + 1) && hash(y, x) % 2 === 0) {
      pix.px(xx, y + 1, palette.joint);
    }
  });
}

/** Скол: дыра и тёмный край свежего излома. br — доля меньшего радиуса. */
function chip(
  pix: Pix,
  oval: Oval,
  flip: number,
  bx: number,
  by: number,
  br: number,
): void {
  const rad = Math.max(2, br * Math.min(oval.rx, oval.ry));
  const cx = oval.cx + bx * flip * oval.rx;
  const cy = oval.cy + by * oval.ry;
  const x0 = Math.floor(cx - rad);
  const x1 = Math.ceil(cx + rad);
  const y0 = Math.floor(cy - rad);
  const y1 = Math.ceil(cy + rad);
  const r2 = rad * rad;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r2 || !opaque(pix, x, y)) {
        continue;
      }
      pix.erase(x, y);
    }
  }
  for (let y = y0 - 1; y <= y1 + 1; y += 1) {
    for (let x = x0 - 1; x <= x1 + 1; x += 1) {
      if (!opaque(pix, x, y) || !besideHole(pix, x, y)) {
        continue;
      }
      pix.px(x, y, hash(x, y) % 3 === 0 ? palette.line : palette.stoneBand);
    }
  }
}

function besideHole(pix: Pix, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) {
        continue;
      }
      if (!opaque(pix, x + dx, y + dy)) {
        return true;
      }
    }
  }
  return false;
}

function opaque(pix: Pix, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= pix.w || y >= pix.h) {
    return false;
  }
  return pix.data[(y * pix.w + x) * 4 + 3]! > 16;
}

function walk(
  pts: readonly [number, number][],
  plot: (x: number, y: number) => void,
): void {
  for (let i = 0; i < pts.length - 1; i += 1) {
    const from = pts[i];
    const to = pts[i + 1];
    if (!from || !to) {
      continue;
    }
    const [x0, y0] = from;
    const [x1, y1] = to;
    const steps = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      plot(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t));
    }
  }
}
