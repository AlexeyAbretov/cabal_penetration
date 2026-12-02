import { palette } from '../../../constants';
import type { Ground } from '../../ground';
import { belowHorizon, fitScale, sceneDepth, type Rect } from '../../../layout';
import type { HouseMark } from '../../../types/house';
import { hash, Pix, stamp } from '../../../scenes/play/pix';
import { controlTower, hangarDome, steelHangar } from './airport';
import {
  fillSky,
  houseYards,
  paintMountains,
  sandyGrassTone,
  yard,
  yardTone,
  type YardSpec,
} from './earth';

/**
 * Земля 1-3. Песок у дороги, за забором — бетон, серый асфальт с полосой.
 * Сетка, ангары и вышка на всю ширину сцены. Размер ближний.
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
  if (fieldH > 0) {
    stamp(pix, paintField(houses, w, fieldH), 0, skyH);
    paintAirbaseFence(pix, skyH, fieldH);
    paintAirbaseSkyline(pix, skyH, fieldH);
  }
  return pix;
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  const pix = new Pix(w, h);
  for (let y = 0; y < h; y += 1) {
    const gy = fieldH + y;
    const edges = gateEdges(gy, w, fieldH, true);
    for (let x = 0; x < w; x += 1) {
      if (x >= edges.left && x <= edges.right) {
        pix.px(x, y, asphaltTone(x, y, edges));
      } else {
        pix.px(x, y, sandyGrassTone(x, gy));
      }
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
  for (const spec of doorYards) {
    yard(pix, spec);
  }
  paintAirbaseApron(pix, w, h);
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

/** Бетон площадки за сеткой, до кромки забора. */
function concreteTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 29 === 0) {
    return palette.pebble;
  }
  if (n % 19 === 0) {
    return palette.wallLite;
  }
  if (n % 13 === 0) {
    return palette.mortar;
  }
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
  if (stripe && hash(x, y + 3) % 4 !== 0) {
    return palette.ink;
  }
  if (x <= edges.left + 1 || x >= edges.right - 1) {
    return palette.iron;
  }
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
      if (jx < 1 || jy < 1 || jx >= w - 1 || jy >= h) {
        continue;
      }
      if (road[jy * w + jx]) {
        continue;
      }
      if (hash(jx, jy) % 3 !== 0) {
        continue;
      }
      pix.px(jx, jy, palette.grassLite);
      if (hash(jx + 1, jy) % 2 === 0) {
        pix.px(jx + 1, jy, palette.grass);
      }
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
    x0: 0,
    x1: w,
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
  if (airbaseBehindFence(tx, gy, w, h)) {
    return concreteTone(tx, gy);
  }
  return sandyGrassTone(tx, gy);
}

let doorYards: YardSpec[] = [];

function wornTone(x: number, y: number): number | null {
  for (const spec of doorYards) {
    const tone = yardTone(x, y, spec);
    if (tone !== null) {
      return tone;
    }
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
    if (worn !== null) {
      return { tone: worn, dirt: true };
    }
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
  if (gy < 0) {
    return { tone: palette.dirtLite, dirt: false };
  }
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

/** Бетон за сеткой. Дорога по центру остаётся асфальтом. */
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

/**
 * Ангары и вышка на всю ширину: крайние у рамки, ближние у ворот.
 * Размер прежний, ближний. Рисунок поверх сетки, вышка в небе.
 */
function paintAirbaseSkyline(pix: Pix, skyH: number, fieldH: number): void {
  const band = airbaseFenceBand(pix.w, fieldH);
  const ground = skyH + band.sole;
  const s = closeAirbaseScale(pix.w, band.sole, skyH);
  const pad = 4 * s;
  const gateHalf = Math.floor(band.gapW / 2);
  const gateLeft = band.mid - gateHalf;
  const gateRight = band.mid + gateHalf;
  const smallW = 22 * s;
  const midW = 32 * s;
  const largeW = 48 * s;
  const largeH = 13 * s;
  const cabinW = 13 * s;
  const smallCx = Math.floor(smallW / 2 + 80);
  let midCx = gateLeft - pad - Math.floor(midW / 2);
  const smallRight = smallCx + Math.floor(smallW / 2);
  if (midCx - Math.floor(midW / 2) < smallRight + pad) {
    midCx = smallRight + pad + Math.floor(midW / 2);
  }
  const towerCx = gateRight + pad + Math.floor(cabinW / 2);
  let largeCx = pix.w - Math.floor(largeW / 2 + 110);
  const towerRight = towerCx + Math.floor(cabinW / 2);
  if (largeCx - Math.floor(largeW / 2) < towerRight + pad) {
    largeCx = towerRight + pad + Math.floor(largeW / 2);
  }
  steelHangar(pix, smallCx, ground, smallW, 9 * s);
  steelHangar(pix, midCx, ground, midW, 12 * s);
  steelHangar(pix, largeCx, ground, largeW, largeH);
  hangarDome(pix, largeCx, ground, largeH, s);
  controlTower(pix, towerCx, ground, s);
}

/**
 * Ближний размер, как до растягивания на всю ширину.
 * Узкая сцена по-прежнему уменьшает ангары, чтобы они сели у ворот.
 */
function closeAirbaseScale(w: number, sole: number, skyH: number): number {
  const mid = Math.round(w * 0.5);
  const gateHalf = Math.floor(Math.max(18, Math.round(w * 0.11)) / 2);
  const left = mid - gateHalf - Math.round(w * 0.12);
  const right = Math.round(w * 0.88) - (mid + gateHalf);
  const leftUnit = 22 + 32 + 8;
  const rightUnit = 13 + 48 + 8;
  const fit = Math.floor(Math.min(left / leftUnit, right / rightUnit));
  const bySky = Math.floor((skyH + sole) / 37);
  return Math.max(1, Math.min(3, fit, bySky));
}

/** Сетка и табличка. Ангары рисуются следом и закрывают забор. */
function paintAirbaseFence(pix: Pix, skyH: number, fieldH: number): void {
  const band = airbaseFenceBand(pix.w, fieldH);
  const sole = skyH + band.sole;
  const fenceH = band.sole - band.top;
  chainFence(pix, band.x0, band.x1, sole, fenceH);
  keepOutGate(pix, band.mid, sole, fenceH);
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
        if (y + 1 < sole - 1) {
          pix.px(x, y + 1, palette.ironLite);
        }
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
    if (letters[i] === ' ') {
      continue;
    }
    pix.fill(start + i * 2, top - signH + 1, 1, signH - 2, palette.steel);
  }
  pix.fill(mid - Math.floor(gapW / 2), sole - 1, gapW, 1, palette.dirtDark);
}
