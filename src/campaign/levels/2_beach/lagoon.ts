import { hash, Pix, stamp } from '../../../gfx/pix';
import type { Ground } from '../../../ground';
import { fieldScale, fitScale, sceneDepth, type Rect } from '../../../layout';
import { palette } from '../../../palette';
import { cliffTone, paintRidge, ridgeFoot, type RidgeView } from './headland';
import {
  beachLocal,
  fillSolid,
  foamTone,
  isOpenWater,
  paintBeachSky,
  paintTufts,
  sampleBeach,
  sandTone,
  waterTone,
  wetTone,
  type WaterKind,
} from './shore';

/**
 * Земля 2-1. Пляж, пруд и море у горизонта слева от мыса.
 * Вокруг пруда тонкая трава.
 * Мыс справа — левый подъём той же гряды, что на 2-2 уже близко.
 * Деревьев, домов и стены на этом слое нет.
 */
const farRidge: RidgeView = {
  from: 0.56,
  to: 1.08,
  u0: 0,
  u1: 0.42,
  rise: 0.32,
  wall: 0.18,
  foot: 0.05,
};

export function lagoonGround(): Ground {
  return {
    backdrop: (width, skyH, fieldH) => paintBackdrop(width, skyH, fieldH),
    track: paintTrack,
    at: groundAt,
    water: waterAt,
    waterScale: splashScale,
    rails: () => ({ left: [], right: [], fit: 1 }),
  };
}

function paintBackdrop(w: number, skyH: number, fieldH: number): Pix {
  const pix = new Pix(w, Math.max(1, skyH + fieldH));
  if (skyH > 0) {
    stamp(pix, paintBeachSky(w, skyH), 0, 0);
  }
  if (fieldH > 0) {
    stamp(pix, paintField(w, fieldH), 0, skyH);
  }
  paintRidge(pix, skyH, farRidge);
  return pix;
}

function paintField(w: number, h: number): Pix {
  const depth = depthOf(w, h);
  const pix = fillSolid(w, h, (x, y) => cell(x, y, w, depth));
  paintTufts(pix, h, (x, y) => !openSand(x, y, w, depth));
  return pix;
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  const depth = depthOf(w, fieldH);
  return fillSolid(w, h, (x, y) => cell(x, fieldH + y, w, depth));
}

function groundAt(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
): { tone: number; dirt: boolean } {
  return sampleBeach(x, y, field, track, (lx, ly, w, fieldH) =>
    cell(lx, ly, w, depthOf(w, fieldH)),
  );
}

function depthOf(w: number, h: number): number {
  return sceneDepth({ x: 0, y: 0, width: w, height: h });
}

function waterAt(x: number, y: number, field: Rect, track: Rect): boolean {
  const local = beachLocal(x, y, field, track);
  if (!local) {
    return false;
  }
  const depth = depthOf(local.w, local.h);
  if (ridgeFoot(local.x, local.y, local.w, depth, farRidge)) {
    return false;
  }
  if (isOpenWater(pondAt(local.x, local.y, local.w, depth))) {
    return true;
  }
  return isOpenWater(horizonSea(local.x, local.y, local.w, depth));
}

/** Море у горизонта мельче, как дальняя граната. Пруд остаётся полным. */
function splashScale(x: number, y: number, field: Rect, track: Rect): number {
  const local = beachLocal(x, y, field, track);
  if (!local) {
    return 1;
  }
  const depth = depthOf(local.w, local.h);
  if (ridgeFoot(local.x, local.y, local.w, depth, farRidge)) {
    return 1;
  }
  if (isOpenWater(pondAt(local.x, local.y, local.w, depth))) {
    return 1;
  }
  if (!isOpenWater(horizonSea(local.x, local.y, local.w, depth))) {
    return 1;
  }
  return fieldScale(y, field) * fitScale(field);
}

function cell(x: number, y: number, w: number, depth: number): number {
  if (ridgeFoot(x, y, w, depth, farRidge)) {
    return cliffTone(x, y);
  }
  const pond = waterColor(pondAt(x, y, w, depth), x, y);
  if (pond !== null) {
    return pond;
  }
  if (grassAt(x, y, w, depth)) {
    return grassRimTone(x, y);
  }
  const sea = waterColor(horizonSea(x, y, w, depth), x, y);
  if (sea !== null) {
    return sea;
  }
  return sandTone(x, y, false, false);
}

function waterColor(kind: WaterKind, x: number, y: number): number | null {
  if (kind === 'deep' || kind === 'shallow') {
    return waterTone(x, y, kind === 'shallow');
  }
  if (kind === 'foam') {
    return foamTone(x, y);
  }
  if (kind === 'wet') {
    return wetTone(x, y);
  }
  return null;
}

/** Клочок травы: тёмный или светлый стежок, не ровная заливка. */
function grassRimTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 7 === 0) {
    return palette.grassDark;
  }
  if (n % 11 === 0) {
    return palette.grassLite;
  }
  return palette.grass;
}

function openSand(x: number, y: number, w: number, depth: number): boolean {
  if (ridgeFoot(x, y, w, depth, farRidge)) {
    return false;
  }
  if (pondAt(x, y, w, depth) !== null || grassBand(x, y, w, depth)) {
    return false;
  }
  return horizonSea(x, y, w, depth) === null;
}

/**
 * Море у горизонта слева от мыса. Ближе к скале берег поднимается
 * и встречается с подошвой, без вертикального среза.
 * На 2-2 этот же берег уже близко.
 */
function horizonSea(x: number, y: number, w: number, depth: number): WaterKind {
  const toe = farRidge.from * w;
  const face = w * 0.74;
  if (x > face) {
    return null;
  }
  const jag = (hash(7, x >> 2) % 5) - 2;
  let reach: number;
  if (x < toe) {
    const t = x / Math.max(1, toe);
    reach = depth * (0.08 - t * 0.05);
  } else {
    const span = Math.max(1, face - toe);
    const t = (x - toe) / span;
    reach = depth * (0.04 * (1 - t));
  }
  reach += jag;
  if (y > reach + 4) {
    return null;
  }
  if (y > reach) {
    return 'wet';
  }
  if (y > reach - 3) {
    return 'foam';
  }
  if (y > reach * 0.55) {
    return 'shallow';
  }
  return 'deep';
}

/** Толщина травы снаружи пены, пиксели земли. */
const rimPx = 4;

/**
 * Пруд. Снаружи пены тонкая трава одной толщины в пикселях:
 * на плоском овале бока не толще верха. Клочки редкие, трава — не вода.
 */
function pondAt(x: number, y: number, w: number, depth: number): WaterKind {
  const spot = pondSpot(x, y, w, depth);
  if (!spot || spot.r > spot.limit) {
    return null;
  }
  if (spot.r <= spot.limit * 0.7) {
    return 'deep';
  }
  if (spot.r <= spot.limit * 0.92) {
    return 'shallow';
  }
  return 'foam';
}

function grassAt(x: number, y: number, w: number, depth: number): boolean {
  return grassBand(x, y, w, depth) && hash(x >> 1, y >> 1) % 4 === 0;
}

function grassBand(x: number, y: number, w: number, depth: number): boolean {
  const spot = pondSpot(x, y, w, depth);
  if (!spot || spot.r <= spot.limit) {
    return false;
  }
  const grad =
    Math.hypot(spot.nx / spot.rx, spot.ny / spot.ry) / Math.max(spot.r, 1e-4);
  return (spot.r - spot.limit) / grad <= rimPx;
}

type PondSpot = {
  nx: number;
  ny: number;
  r: number;
  limit: number;
  rx: number;
  ry: number;
};

function pondSpot(
  x: number,
  y: number,
  w: number,
  depth: number,
): PondSpot | null {
  const cx = w * 0.44;
  const cy = depth * 0.55;
  const rx = Math.max(8, w * 0.34);
  const ry = Math.max(6, depth * 0.26);
  const nx = (x + 0.5 - cx) / rx;
  const ny = (y + 0.5 - cy) / ry;
  const r = Math.hypot(nx, ny);
  if (r > 1.8) {
    return null;
  }
  return { nx, ny, r, limit: pondLimit(nx, ny), rx, ry };
}

const pondSteps = 18;

function bucketLimit(b: number): number {
  const i = ((b % pondSteps) + pondSteps) % pondSteps;
  let limit = 0.86 + (hash(i, 21) % 5) * 0.03;
  if (i <= 2 || i >= pondSteps - 2) {
    limit -= 0.14;
  }
  if (Math.abs(i - pondSteps / 2) <= 2) {
    limit += 0.06;
  }
  return limit;
}

/** Рваный берег: слева выемка, справа вода чуть шире. */
function pondLimit(nx: number, ny: number): number {
  const ang = Math.atan2(ny, nx);
  const f = ((ang + Math.PI) / (Math.PI * 2)) * pondSteps;
  const i0 = Math.floor(f);
  const frac = f - i0;
  const a = bucketLimit(i0);
  const b = bucketLimit(i0 + 1);
  return a + (b - a) * frac;
}
