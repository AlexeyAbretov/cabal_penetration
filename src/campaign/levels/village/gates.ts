import { palette } from '../../../constants';
import type { Ground } from '../../ground';
import { belowHorizon, fitScale, sceneDepth, type Rect } from '../../../layout';
import type { HouseMark } from '../../../types/house';
import { hash, Pix, stamp } from '../../../scenes/play/pix';
import {
  fillSky,
  houseYards,
  paintMountains,
  yard,
  yardTone,
  type YardSpec,
} from './earth';

/**
 * Земля 1-3. Песок у дороги, за забором — бетон, серый асфальт с полосой.
 * У ворот авиабазы: сетка, табличка KEEP OUT, вышка, постройки за оградой.
 * Горы ближе, чем на 1-2. Врагов на этом слое нет.
 */
export function gateGround(houses: readonly HouseMark[]): Ground {
  return {
    backdrop: (width, skyH, fieldH) =>
      paintBackdrop(houses, width, skyH, fieldH),
    track: paintTrack,
    at: groundAt,
    rails: () => ({ left: [], right: [], fit: 1 }),
  };
}

function paintBackdrop(
  houses: readonly HouseMark[],
  w: number,
  skyH: number,
  fieldH: number,
): Pix {
  const pix = new Pix(w, Math.max(1, skyH + fieldH));
  if (skyH > 0) {
    const sky = fillSky(w, skyH);
    paintMountains(sky, skyH, 1.38);
    stamp(pix, sky, 0, 0);
  }
  if (fieldH > 0) stamp(pix, paintField(houses, w, fieldH), 0, skyH);
  return pix;
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  const pix = new Pix(w, h);
  for (let y = 0; y < h; y += 1) {
    const gy = fieldH + y;
    const edges = gateEdges(gy, w, fieldH, true);
    for (let x = 0; x < w; x += 1) {
      if (x >= edges.left && x <= edges.right)
        pix.px(x, y, asphaltTone(x, y, edges));
      else pix.px(x, y, sandyGrassTone(x, gy));
    }
  }
  return pix;
}

function paintField(houses: readonly HouseMark[], w: number, h: number): Pix {
  const pix = new Pix(w, h);
  const road = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const edges = gateEdges(y, w, h);
    for (let x = 0; x < w; x += 1) {
      if (x >= edges.left && x <= edges.right) {
        road[y * w + x] = 1;
        pix.px(x, y, asphaltTone(x, y, edges));
      } else {
        pix.px(x, y, sandyGrassTone(x, y));
      }
    }
  }
  const field: Rect = { x: 0, y: 0, width: w, height: h };
  const fit = fitScale(field);
  scatterGrass(pix, road, w, h, fit);
  doorYards = houseYards(houses, field);
  for (const spec of doorYards) yard(pix, spec);
  paintAirbaseGate(pix, w, h);
  return pix;
}

/** Дорога в ворота. Ширина ближе к 1-2, сходится к горизонту. */
function gateEdges(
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
  const wobble = ((hash(6, y) % 3) - 1) * fade;
  const half = Math.min(w * 0.28, Math.max(2, near * 0.24 * w) + wobble);
  return { left: mid - half, right: mid + half };
}

/** Песок с редкой травой, как у оригинала на 1-3. */
function sandyGrassTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 83 === 0) return palette.grassLite;
  if (n % 97 === 0) return palette.grass;
  if (n % 31 === 0) return palette.pebble;
  if (n % 23 === 0) return palette.dirtDark;
  if (n % 17 === 0) return palette.dirtLite;
  return n % 9 === 0 ? palette.dirt : palette.dirtLite;
}

/** Бетон площадки за сеткой, до кромки забора. */
function concreteTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 29 === 0) return palette.pebble;
  if (n % 19 === 0) return palette.wallLite;
  if (n % 13 === 0) return palette.mortar;
  return n % 7 === 0 ? palette.cream : palette.creamLite;
}

function asphaltTone(
  x: number,
  y: number,
  edges: { left: number; right: number },
): number {
  const width = Math.max(1, edges.right - edges.left);
  const mid = edges.left + width / 2;
  const stripe = Math.abs(x - mid) < 1.2;
  const n = hash(x, y);
  const base =
    n % 23 === 0
      ? palette.pebble
      : n % 17 === 0
        ? palette.wallLite
        : palette.ironLite;
  if (stripe && hash(x, y + 3) % 4 !== 0) return palette.ink;
  if (x <= edges.left + 1 || x >= edges.right - 1) return palette.iron;
  return base;
}

function scatterGrass(
  pix: Pix,
  road: Uint8Array,
  w: number,
  h: number,
  fit: number,
): void {
  const step = Math.max(14, Math.round(18 * fit));
  for (let y = step; y < h - 2; y += step) {
    for (let x = 4; x < w; x += step) {
      const jx = x + (hash(x, y) % 7) - 3;
      const jy = y + (hash(y, x) % 5) - 2;
      if (jx < 1 || jy < 1 || jx >= w - 1 || jy >= h) continue;
      if (road[jy * w + jx]) continue;
      if (hash(jx, jy) % 3 !== 0) continue;
      pix.px(jx, jy, palette.grassLite);
      if (hash(jx + 1, jy) % 2 === 0) pix.px(jx + 1, jy, palette.grass);
    }
  }
}

type FenceBand = {
  x0: number;
  x1: number;
  sole: number;
  top: number;
  mid: number;
  gapW: number;
  horizon: number;
};

function airbaseFenceBand(w: number, h: number): FenceBand {
  const field = { x: 0, y: 0, width: w, height: h };
  const horizon = Math.max(4, Math.round(h * 0.06));
  const gateY = Math.round(belowHorizon(0.11, field));
  const sole = Math.max(gateY, horizon + 8);
  const fenceH = Math.max(8, Math.round(h * 0.055));
  const top = sole - fenceH;
  const mid = Math.round(w * 0.5);
  const gapW = Math.max(18, Math.round(w * 0.11));
  return {
    x0: Math.round(w * 0.12),
    x1: Math.round(w * 0.88),
    sole,
    top,
    mid,
    gapW,
    horizon,
  };
}

function airbaseBehindFence(
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  const band = airbaseFenceBand(w, h);
  return y >= 0 && y < band.sole && x >= band.x0 && x < band.x1;
}

function toneOffRoad(tx: number, gy: number, w: number, h: number): number {
  if (airbaseBehindFence(tx, gy, w, h)) return concreteTone(tx, gy);
  return sandyGrassTone(tx, gy);
}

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
    const edges = gateEdges(gy, track.width, field.height, true);
    const onRoad = tx >= edges.left && tx <= edges.right;
    const apron = airbaseBehindFence(tx, gy, track.width, field.height);
    return {
      tone: onRoad
        ? asphaltTone(tx, gy, edges)
        : toneOffRoad(tx, gy, track.width, field.height),
      dirt: onRoad || apron,
    };
  }
  const gy = yi - field.y;
  const tx = xi - field.x;
  if (gy < 0) return { tone: palette.dirtLite, dirt: false };
  const edges = gateEdges(gy, field.width, field.height);
  const onRoad = tx >= edges.left && tx <= edges.right;
  const apron = airbaseBehindFence(tx, gy, field.width, field.height);
  return {
    tone: onRoad
      ? asphaltTone(tx, gy, edges)
      : toneOffRoad(tx, gy, field.width, field.height),
    dirt: onRoad || apron,
  };
}

/**
 * Ворота KEEP OUT, сетчатый забор, вышка и ангары за оградой.
 * Центр дороги остаётся проходом к воротам.
 */
function paintAirbaseApron(pix: Pix, w: number, h: number): void {
  const band = airbaseFenceBand(w, h);
  for (let y = 0; y < band.sole; y += 1) {
    const edges = gateEdges(y, w, h);
    for (let x = band.x0; x < band.x1; x += 1) {
      const onRoad = x >= edges.left && x <= edges.right;
      pix.px(x, y, onRoad ? asphaltTone(x, y, edges) : concreteTone(x, y));
    }
  }
}

function paintAirbaseGate(pix: Pix, w: number, h: number): void {
  const band = airbaseFenceBand(w, h);
  const fenceH = band.sole - band.top;
  paintAirbaseApron(pix, w, h);
  chainFence(pix, band.x0, band.x1, band.sole, fenceH);
  keepOutGate(pix, band.mid, band.sole, fenceH);
  tower(pix, Math.round(w * 0.42), band.sole);
  farHangar(pix, Math.round(w * 0.24), band.sole, 54, 22, false);
  farHangar(pix, Math.round(w * 0.72), band.sole, 38, 18, true);
  bunker(pix, Math.round(w * 0.58), band.sole);
}

function chainFence(
  pix: Pix,
  x0: number,
  x1: number,
  sole: number,
  height: number,
): void {
  const top = sole - height;
  for (let x = x0; x < x1; x += 1) {
    const post = x % 14 === 0;
    const color = post ? palette.iron : palette.ironLite;
    pix.fill(x, top, 1, height, color);
    if (!post) {
      for (let y = top + 2; y < sole - 2; y += 3) {
        const diag = (x + y) % 6 < 3 ? palette.pebble : palette.iron;
        pix.px(x, y, diag);
        if (y + 1 < sole - 1) pix.px(x, y + 1, palette.ironLite);
      }
    }
  }
  pix.fill(x0, top, x1 - x0, 1, palette.iron);
  pix.fill(x0, sole - 2, x1 - x0, 1, palette.iron);
}

function keepOutGate(
  pix: Pix,
  mid: number,
  sole: number,
  fenceH: number,
): void {
  const gapW = Math.max(18, Math.round(pix.w * 0.11));
  const gateW = Math.max(12, Math.round(gapW * 0.7));
  const top = sole - fenceH - 2;
  const signH = Math.max(6, Math.round(fenceH * 0.55));
  const signW = Math.max(16, Math.round(gateW * 1.1));
  pix.fill(mid - Math.floor(gateW / 2), top, gateW, fenceH, palette.ironLite);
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
  const letters = 'KEEP OUT';
  const start = mid - Math.floor((letters.length * 2) / 2);
  for (let i = 0; i < letters.length; i += 1) {
    if (letters[i] === ' ') continue;
    pix.fill(start + i * 2, top - signH + 1, 1, signH - 2, palette.steel);
  }
  pix.fill(mid - Math.floor(gapW / 2), sole - 1, gapW, 1, palette.dirtDark);
}

function tower(pix: Pix, cx: number, ground: number): void {
  const fit = Math.max(1, Math.round(pix.w / 420));
  const s = fit;
  const baseW = 11 * s;
  const baseH = 4 * s;
  const shaftW = 6 * s;
  const shaftH = 34 * s;
  const cabinW = 16 * s;
  const cabinH = 9 * s;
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
  pix.fill(cx, cabinTop - 10 * s, s, 10 * s, palette.ironLite);
  pix.fill(cx - 2 * s, cabinTop - 7 * s, 5 * s, s, palette.iron);
}

function farHangar(
  pix: Pix,
  cx: number,
  ground: number,
  width: number,
  height: number,
  green: boolean,
): void {
  if (width < 8 || height < 6) return;
  const left = cx - Math.floor(width / 2);
  const roofH = Math.max(3, Math.round(height * 0.32));
  const top = ground - height;
  const roofLite = green ? palette.shutter : palette.roofLite;
  const roofDark = green ? palette.shutterDark : palette.roofDark;
  const roof = green ? palette.grassDeep : palette.roof;
  for (let x = left; x < left + width; x += 1) {
    for (let y = top; y < top + roofH; y += 1) {
      const stripe = (x + y) % 5 === 0 ? roofDark : roof;
      pix.px(x, y, hash(x, y) % 11 === 0 ? roofLite : stripe);
    }
  }
  pix.fill(left, top + roofH, width, height - roofH, palette.steel);
  const doorW = Math.max(4, Math.round(width * 0.28));
  pix.fill(
    cx - Math.floor(doorW / 2),
    ground - height + roofH + 1,
    doorW,
    height - roofH - 2,
    palette.steelDark,
  );
}

function bunker(pix: Pix, cx: number, ground: number): void {
  const w = 20;
  const h = 12;
  pix.fill(cx - Math.floor(w / 2), ground - h, w, h, palette.wallLite);
  pix.fill(cx - Math.floor(w / 2), ground - h, w, 2, palette.pebble);
  pix.fill(cx - 2, ground - h - 4, 4, 4, palette.iron);
}
