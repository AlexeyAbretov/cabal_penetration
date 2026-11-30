import { palette } from '../../../constants';
import type { Ground } from '../../ground';
import { belowHorizon, fitScale, sceneDepth, type Rect } from '../../../layout';
import type { HouseMark } from '../../../types/house';
import type { StairMark } from '../../../types/stair';
import { disc, hash, lerpColor, Pix, stamp } from '../../../scenes/play/pix';
import {
  dirtTone,
  fillSky,
  grassTone,
  houseYards,
  paintMountains,
  sandyGrassTone,
  sow,
  yard,
  yardTone,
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
  if (fieldH > 0) stamp(pix, paintField(houses, stairs, w, fieldH), 0, skyH);
  if (skyH > 0) paintAirport(pix, skyH);
  return pix;
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  const pix = new Pix(w, h);
  for (let y = 0; y < h; y += 1) {
    const gy = fieldH + y;
    const edges = approachEdges(gy, w, fieldH, true);
    for (let x = 0; x < w; x += 1) {
      if (x >= edges.left && x <= edges.right)
        pix.px(x, y, dirtTone(x, gy, edges));
      else pix.px(x, y, approachOffRoadTone(x, gy, fieldH));
    }
  }
  return pix;
}

function paintField(
  houses: readonly HouseMark[],
  stairs: readonly StairMark[],
  w: number,
  h: number,
): Pix {
  const pix = new Pix(w, h);
  const dirt = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const edges = approachEdges(y, w, h);
    for (let x = 0; x < w; x += 1) {
      if (x >= edges.left && x <= edges.right) {
        dirt[y * w + x] = 1;
        pix.px(x, y, dirtTone(x, y, edges));
      } else {
        pix.px(x, y, approachOffRoadTone(x, y, h));
      }
    }
  }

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
  for (const spec of doorYards) yard(pix, spec);
  if (stairs.length === 0) paintGroundStairs(pix, w, h, field, fit);
  farRocks(pix, w, h);
  return pix;
}

/** Пятна у дверей. Посадка дома берёт их цвет, а не газон поверх жёлтого. */
let doorYards: YardSpec[] = [];

function wornTone(x: number, y: number): number | null {
  for (const spec of doorYards) {
    const tone = yardTone(x, y, spec);
    if (tone !== null) return tone;
  }
  return null;
}

function groundAt(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
): { tone: number; dirt: boolean } {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (yi < track.y) {
    const worn = wornTone(xi - field.x, yi - field.y);
    if (worn !== null) return { tone: worn, dirt: true };
  }
  if (yi >= track.y) {
    const gy = field.height + (yi - track.y);
    const tx = xi - track.x;
    const edges = approachEdges(gy, track.width, field.height, true);
    const dirt = tx >= edges.left && tx <= edges.right;
    const off = approachOffRoadTone(tx, gy, field.height);
    return {
      tone: dirt ? dirtTone(tx, gy, edges) : off,
      dirt,
    };
  }
  const gy = yi - field.y;
  const tx = xi - field.x;
  if (gy < 0) return { tone: palette.grass, dirt: false };
  const edges = approachEdges(gy, field.width, field.height);
  const dirt = tx >= edges.left && tx <= edges.right;
  const off = approachOffRoadTone(tx, gy, field.height);
  return { tone: dirt ? dirtTone(tx, gy, edges) : off, dirt };
}

/**
 * Сверху песок к дальнему аэродрому, снизу зелёный газон. Между ними
 * плавная полоса, как на референсе 1-2.
 */
function approachOffRoadTone(x: number, y: number, h: number): number {
  const sandyEnd = h * 0;
  const grassStart = h * 0.1;
  if (y <= sandyEnd) return sandyGrassTone(x, y);
  if (y >= grassStart) return grassTone(x, y);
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
  const s = Math.max(1, Math.round(skyH / 170));
  const ground = skyH + s;
  const wallH = 5 * s;
  const gap = 16 * s;
  const mid = Math.round(w * 0.5);
  const x0 = Math.round(w * 0.2);
  const x1 = Math.round(w * 0.8);
  for (let x = x0; x < x1; x += 1) {
    if (Math.abs(x - mid) < gap) continue;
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
  hangar(pix, Math.round(w * 0.36), ground, 22 * s, 9 * s);
  hangar(pix, Math.round(w * 0.43), ground, 32 * s, 12 * s);
  hangar(pix, Math.round(w * 0.66), ground, 48 * s, 13 * s);
  const right = Math.round(w * 0.66);
  disc(pix, right + 8 * s, ground - 13 * s, 4 * s, 3 * s, palette.steelLite);
  tower(pix, Math.round(w * 0.55), ground, s);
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
  if (spanW < 1) return;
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
  const signH = Math.max(2 * s, Math.round(wallH * 0.55));
  const signW = Math.max(6 * s, Math.round(spanW * 0.55));
  pix.fill(
    mid - Math.floor(signW / 2),
    top - signH - 1,
    signW,
    signH,
    palette.ink,
  );
  pix.fill(
    mid - Math.floor(signW / 2),
    top - signH - 1,
    signW,
    1,
    palette.pebble,
  );
  if (s >= 2) {
    const letters = 'KEEP OUT';
    const start = mid - Math.floor((letters.length * s) / 2);
    for (let i = 0; i < letters.length; i += 1) {
      if (letters[i] === ' ') continue;
      pix.fill(
        start + i * s,
        top - signH + 1,
        Math.max(1, s - 1),
        Math.max(1, signH - 2),
        palette.steel,
      );
    }
  }
  const roadW = Math.max(6 * s, Math.round(gap * 0.85));
  pix.fill(mid - Math.floor(roadW / 2), ground - 1, roadW, 1, palette.dirtDark);
  pix.px(mid - gap, top, palette.iron);
  pix.px(mid + gap, top, palette.iron);
  pix.fill(mid - gap, top, 1, wallH, palette.ironLite);
  pix.fill(mid + gap, top, 1, wallH, palette.ironLite);
}

function hangar(
  pix: Pix,
  cx: number,
  ground: number,
  width: number,
  height: number,
): void {
  if (width < 6 || height < 5) return;
  const left = cx - Math.floor(width / 2);
  const roofH = Math.max(2, Math.round(height * 0.3));
  const top = ground - height;
  pix.fill(left, top, width, roofH, palette.steelDark);
  pix.fill(left, top, width, 1, palette.steelLite);
  pix.fill(left, top + roofH, width, height - roofH, palette.steel);
  const doorW = Math.max(3, Math.round(width * 0.3));
  const doorH = Math.max(2, height - roofH - 1);
  pix.fill(
    cx - Math.floor(doorW / 2),
    ground - doorH,
    doorW,
    doorH,
    palette.steelDark,
  );
}

function tower(pix: Pix, cx: number, ground: number, s: number): void {
  const baseW = 9 * s;
  const baseH = 3 * s;
  const shaftW = 5 * s;
  const shaftH = 20 * s;
  const cabinW = 13 * s;
  const cabinH = 7 * s;
  pix.fill(
    cx - Math.floor(baseW / 2),
    ground - baseH,
    baseW,
    baseH,
    palette.creamDark,
  );
  const shaftTop = ground - baseH - shaftH;
  pix.fill(
    cx - Math.floor(shaftW / 2),
    shaftTop,
    shaftW,
    shaftH,
    palette.cream,
  );
  pix.fill(cx - Math.floor(shaftW / 2), shaftTop, s, shaftH, palette.creamLite);
  const cabinTop = shaftTop - cabinH;
  pix.fill(
    cx - Math.floor(cabinW / 2),
    cabinTop,
    cabinW,
    cabinH,
    palette.steel,
  );
  pix.fill(cx - Math.floor(cabinW / 2), cabinTop, cabinW, s, palette.steelDark);
  pix.fill(
    cx - Math.floor(cabinW / 2) + s,
    cabinTop + 2 * s,
    cabinW - 2 * s,
    2 * s,
    palette.glassLite,
  );
  pix.fill(cx, cabinTop - 7 * s, s, 7 * s, palette.ironLite);
  pix.fill(cx - 2 * s, cabinTop - 5 * s, 5 * s, s, palette.iron);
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
  if (near <= far) return;
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const y = Math.round(far + (near - far) * t);
    if (y < 2 || y >= h) continue;
    const edges = approachEdges(y, w, h);
    const stepW = Math.max(8, Math.round((12 + t * 18) * fit));
    const stepH = Math.max(3, Math.round((3 + t * 2) * fit));
    const x = Math.round(edges.left - stepW - 2);
    pix.fill(
      x,
      y - stepH,
      stepW,
      stepH,
      i % 2 === 0 ? palette.pebble : palette.wallLite,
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
    if (x > edges.left - 4 && x < edges.right + 4) continue;
    disc(pix, x, y, 4, 3, palette.pebble);
    pix.px(x - 1, y - 2, palette.creamLite);
  }
}
