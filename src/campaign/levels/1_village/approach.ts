import { palette } from '../../../palette';
import type { Ground } from '../../../ground';
import { belowHorizon, fitScale, sceneDepth, type Rect } from '../../../layout';
import type { HouseMark, StairMark } from '../../../types';
import { paintKeepOutSign } from '../../../gfx/keepOutSign';
import { disc, hash, lerpColor, Pix, stamp } from '../../../gfx/pix';
import { fillRoad, roadGroundAt, wornAtDoor } from './roadPaint';
import { airbaseScale, paintSteelAirbase } from './airport';
import {
  dirtTone,
  fillSky,
  grassTone,
  houseYards,
  paintMountains,
  sandyGrassTone,
  sow,
  yard,
  type YardSpec,
} from './earth';

/**
 * Земля 1-2. Дорога уже, чем в деревне: по бокам кирпичный забор.
 * У горизонта газон сменяется песком, дорога упирается в пустыню
 * перед дальним аэродромом. Горы те же, что на 1-1.
 * В 1-3 площадка подойдёт близко, в 1-4 — уже под ногами.
 * Врагов на этом слое нет.
 */
export function approachGround(
  houses: readonly HouseMark[],
  stairs: readonly StairMark[] = [],
): Ground {
  return {
    backdrop: (width, skyH, fieldH) =>
      paintBackdrop(houses, stairs, width, skyH, fieldH),
    track: paintTrack,
    at: groundAt,
    rails: () => ({ left: [], right: [], fit: 1 }),
  };
}

function paintBackdrop(
  houses: readonly HouseMark[],
  stairs: readonly StairMark[],
  w: number,
  skyH: number,
  fieldH: number,
): Pix {
  const pix = new Pix(w, Math.max(1, skyH + fieldH));
  if (skyH > 0) {
    const sky = fillSky(w, skyH);
    paintMountains(sky, skyH);
    stamp(pix, sky, 0, 0);
  }
  if (fieldH > 0) {
    stamp(pix, paintField(houses, stairs, w, fieldH), 0, skyH);
  }
  if (skyH > 0) {
    paintAirport(pix, skyH);
  }
  return pix;
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  return fillRoad(
    w,
    h,
    (y) => approachEdges(fieldH + y, w, fieldH, true),
    (x, y, on, edges) => {
      const gy = fieldH + y;
      return on && edges
        ? dirtTone(x, gy, edges)
        : approachOffRoadTone(x, gy, fieldH);
    },
  ).pix;
}

function paintField(
  houses: readonly HouseMark[],
  stairs: readonly StairMark[],
  w: number,
  h: number,
): Pix {
  const { pix, road: dirt } = fillRoad(
    w,
    h,
    (y) => approachEdges(y, w, h),
    (x, y, on, edges) =>
      on && edges ? dirtTone(x, y, edges) : approachOffRoadTone(x, y, h),
  );

  const field: Rect = { x: 0, y: 0, width: w, height: h };
  const fit = fitScale(field);
  const grassFrom = Math.round(h * 0.38);
  sow(
    pix,
    dirt,
    w,
    h,
    fit,
    (y, width, height) => approachEdges(y, width, height),
    grassFrom,
  );
  doorYards = houseYards(houses, field);
  for (const spec of doorYards) {
    yard(pix, spec);
  }
  if (stairs.length === 0) {
    paintGroundStairs(pix, w, h, field, fit);
  }
  farRocks(pix, w, h);
  return pix;
}

/** Пятна у дверей. Посадка дома берёт их цвет, а не газон поверх жёлтого. */
let doorYards: YardSpec[] = [];

function wornTone(x: number, y: number): number | null {
  return wornAtDoor(doorYards, x, y);
}

function groundAt(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
): { tone: number; dirt: boolean } {
  return roadGroundAt(
    x,
    y,
    field,
    track,
    wornTone,
    (tx, gy, w, h, foreground) => {
      const edges = approachEdges(gy, w, h, foreground);
      const dirt = tx >= edges.left && tx <= edges.right;
      const off = approachOffRoadTone(tx, gy, h);
      return { tone: dirt ? dirtTone(tx, gy, edges) : off, dirt };
    },
    palette.grass,
  );
}

/**
 * Сверху песок к дальнему аэродрому, снизу зелёный газон. Между ними
 * плавная полоса, как на референсе 1-2.
 */
function approachOffRoadTone(x: number, y: number, h: number): number {
  const sandyEnd = h * 0;
  const grassStart = h * 0.1;
  if (y <= sandyEnd) {
    return sandyGrassTone(x, y);
  }
  if (y >= grassStart) {
    return grassTone(x, y);
  }
  const t = (y - sandyEnd) / (grassStart - sandyEnd);
  return lerpColor(sandyGrassTone(x, y), grassTone(x, y), t);
}

/** Дорога 1-2 сходится в ту же точку, у ног она уже: место кирпичу. */
function approachEdges(
  y: number,
  w: number,
  h: number,
  foreground = false,
): { left: number; right: number } {
  const depth = Math.max(1, sceneDepth({ x: 0, y: 0, width: w, height: h }));
  const t = y / depth;
  const near = t < 1 || foreground ? t : 1 + (t - 1) * 0.12;
  const fade = Math.min(1, t * 4);
  const mid = w * 0.5;
  const wobble = ((hash(8, y) % 3) - 1) * fade;
  const half = Math.min(w * 0.26, Math.max(2, near * 0.22 * w) + wobble);
  return { left: mid - half, right: mid + half };
}

/**
 * Дальний аэродром на линии горизонта, поверх гор.
 * По центру — те же ворота KEEP OUT, что на 1-3. Вышка и ангары по бокам,
 * не за избой и не за руиной.
 */
function paintAirport(pix: Pix, skyH: number): void {
  const w = pix.w;
  const s = airbaseScale(skyH);
  const ground = skyH + s;
  const wallH = 5 * s;
  const gap = 16 * s;
  const mid = Math.round(w * 0.5);
  const x0 = Math.round(w * 0.2);
  const x1 = Math.round(w * 0.8);
  for (let x = x0; x < x1; x += 1) {
    if (Math.abs(x - mid) < gap) {
      continue;
    }
    const post = (x - x0) % (16 * s) < s;
    const height = wallH + (post ? 4 * s : 0);
    for (let i = 0; i < height; i += 1) {
      const y = ground - height + i;
      const seam = i === 0 || (x - x0) % (6 * s) === 0;
      const color = post
        ? palette.pebble
        : seam
          ? palette.mortar
          : palette.cream;
      pix.px(x, y, color);
    }
  }
  distantKeepOutGate(pix, mid, ground, s, gap);
  paintSteelAirbase(pix, ground, s);
}

/** Ворота KEEP OUT на горизонте — уменьшенный силуэт ворот 1-3. */
function distantKeepOutGate(
  pix: Pix,
  mid: number,
  ground: number,
  s: number,
  gap: number,
): void {
  const wallH = 5 * s;
  const left = mid - gap + 1;
  // Цикл забора пропускает mid−gap+1 … mid+gap−1 — столько пикселей и заливаем.
  const spanW = 2 * gap - 1;
  if (spanW < 1) {
    return;
  }
  const top = ground - wallH;
  const post = Math.max(1, s);
  pix.fill(left, top, spanW, wallH, palette.ironLite);
  pix.fill(left, top, post, wallH, palette.iron);
  pix.fill(left + spanW - post, top, post, wallH, palette.iron);
  for (let x = left + post; x < left + spanW - post; x += 1) {
    const weave = (x + top) % (4 * s) < 2 * s;
    for (let y = top + post; y < ground - post; y += 1) {
      if (x % (3 * s) === 0) {
        pix.px(x, y, palette.iron);
        continue;
      }
      pix.px(x, y, weave ? palette.iron : palette.pebble);
    }
  }
  const doorW = Math.max(4 * s, Math.round(spanW * 0.32));
  pix.fill(
    mid - Math.floor(doorW / 2),
    top + post,
    doorW,
    wallH - post,
    palette.iron,
  );
  const signH = Math.max(3 * s, Math.round(wallH * 0.65));
  const signW = Math.max(8 * s, Math.round(spanW * 0.65));
  if (signH >= 5) {
    paintKeepOutSign(pix, mid, top - signH - 1, signW, signH);
  }
  const roadW = Math.max(6 * s, Math.round(gap * 0.85));
  pix.fill(mid - Math.floor(roadW / 2), ground - 1, roadW, 1, palette.dirtDark);
  pix.px(mid - gap, top, palette.iron);
  pix.px(mid + gap, top, palette.iron);
  pix.fill(mid - gap, top, 1, wallH, palette.ironLite);
  pix.fill(mid + gap, top, 1, wallH, palette.ironLite);
}

function paintGroundStairs(
  pix: Pix,
  w: number,
  h: number,
  field: Rect,
  fit: number,
): void {
  const count = 6;
  const far = Math.round(belowHorizon(0.16, field));
  const near = Math.round(belowHorizon(0.5, field));
  if (near <= far) {
    return;
  }
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const y = Math.round(far + (near - far) * t);
    if (y < 2 || y >= h) {
      continue;
    }
    const edges = approachEdges(y, w, h);
    const stepW = Math.max(8, Math.round((12 + t * 18) * fit));
    const stepH = Math.max(3, Math.round((3 + t * 2) * fit));
    const x = Math.round(edges.left - stepW - 2);
    pix.fill(
      x,
      y - stepH,
      stepW,
      stepH,
      i % 2 === 0 ? palette.pebble : palette.stoneLite,
    );
    pix.fill(x, y - stepH, stepW, 1, palette.creamLite);
    pix.fill(x, y - 1, stepW, 1, palette.dirtDark);
  }
}

function farRocks(pix: Pix, w: number, h: number): void {
  const spots = [0.24, 0.74, 0.8];
  for (const fx of spots) {
    const y = Math.max(2, Math.round(h * 0.05));
    const edges = approachEdges(y, w, h);
    const x = Math.round(fx * w);
    if (x > edges.left - 4 && x < edges.right + 4) {
      continue;
    }
    disc(pix, x, y, 4, 3, palette.pebble);
    pix.px(x - 1, y - 2, palette.creamLite);
  }
}
