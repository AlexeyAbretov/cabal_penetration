import { stampBuildingSheetAtFoot } from '../../../gfx/buildingSheetStamp';
import { hash, Pix, stamp } from '../../../gfx/pix';
import { villaSheetPix } from '../../../gfx/villaSheet';
import type { Ground } from '../../../ground';
import { fitScale, sceneDepth, type Rect } from '../../../layout';
import { palette } from '../../../palette';
import { cliffTone } from './headland';
import {
  beachLocal,
  fillSolid,
  paintBeachSky,
  sampleBeach,
  sandTone,
  waterTone,
} from './shore';

/**
 * Земля 2-3. Песок под ногами, по бокам газон.
 * Извилистая дорога того же песка сужается к горизонту.
 * Слева от дороги на горизонте вилла: лист, в землю, не ломается.
 * Под ней узкая кромка воды: через дорогу до правого края.
 * Кромка мочит ступни на пробежке. Граната рвётся как на суше.
 * Скалы как на 2-2: отвес почти до неба, зелёная шапка.
 * Нижние две трети стены в зелени. Силуэт — широкая буква V.
 */

/**
 * Ось дороги: 0 у горизонта, 1 у опорного ближнего края.
 * У горизонта лента узкая, под ногами песок на всю ширину.
 */
const roadKeys = [
  { t: 0, mid: 0.48, half: 0.04 },
  { t: 0.22, mid: 0.62, half: 0.055 },
  { t: 0.4, mid: 0.36, half: 0.09 },
  { t: 0.58, mid: 0.55, half: 0.14 },
  { t: 0.74, mid: 0.42, half: 0.22 },
  { t: 0.88, mid: 0.5, half: 0.4 },
  { t: 1, mid: 0.5, half: 0.62 },
];

export function gladeGround(): Ground {
  return {
    backdrop: (width, skyH, fieldH) => paintBackdrop(width, skyH, fieldH),
    track: paintTrack,
    at: groundAt,
    water: waterAt,
    grenadeSplash: false,
    depart: departAt,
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
  paintMountains(pix, skyH);
  paintVilla(pix, skyH, fieldH);
  return pix;
}

/**
 * Вилла подошвой на горизонте, правый край террасы левее дороги.
 * Кадр 128×80 на опорном окне. Малое окно сжимает её вместе со сценой.
 */
function paintVilla(pix: Pix, skyH: number, fieldH: number): void {
  const src = villaSheetPix();
  const box = villaBox(pix.w, fieldH);
  if (!src || !box || skyH < 4) {
    return;
  }
  const sheet = stampBuildingSheetAtFoot(src, box.w, box.h, false);
  if (!sheet) {
    return;
  }
  stamp(pix, sheet, box.x, skyH - sheet.h + 1);
}

type VillaBox = { x: number; w: number; h: number };

/** Левый край виллы и её размер. Нет листа — пусто. */
function villaBox(w: number, fieldH: number): VillaBox | null {
  const src = villaSheetPix();
  if (!src || fieldH < 1) {
    return null;
  }
  const fit = fitScale({ x: 0, y: 0, width: w, height: fieldH });
  const road = roadEdges(0, w, depthOf(w, fieldH));
  const gap = Math.max(4, Math.round(10 * fit));
  const room = Math.floor(road.left - gap);
  if (room < 8) {
    return null;
  }
  let vw = Math.max(2, Math.round(src.w * fit));
  let vh = Math.max(2, Math.round(src.h * fit));
  if (vw > room) {
    vh = Math.max(2, Math.round((src.h * room) / src.w));
    vw = room;
  }
  return { x: room - vw, w: vw, h: vh };
}

/**
 * Мелкая кромка сразу под подошвой.
 * От левой стены через дорогу до правого края. Ближний край рваный.
 */
function onRim(x: number, y: number, w: number, fieldH: number): boolean {
  const box = villaBox(w, fieldH);
  if (!box || x < box.x) {
    return false;
  }
  const fit = fitScale({ x: 0, y: 0, width: w, height: fieldH });
  const rows = Math.max(2, Math.round(3 * fit));
  const near = rows - 1 + (hash(x >> 2, 11) % 3);
  return y >= 0 && y <= near;
}

function paintField(w: number, h: number): Pix {
  return fillSolid(w, h, (x, y) => cell(x, y, w, h));
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  return fillSolid(w, h, (x, y) => cell(x, fieldH + y, w, fieldH));
}

function groundAt(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
): { tone: number; dirt: boolean } {
  return sampleBeach(x, y, field, track, (lx, ly, w, fieldH) =>
    cell(lx, ly, w, fieldH),
  );
}

function waterAt(x: number, y: number, field: Rect, track: Rect): boolean {
  const local = beachLocal(x, y, field, track);
  if (!local) {
    return false;
  }
  return onRim(local.x, local.y, local.w, local.h);
}

/** Пробежка держится середины песка, а не центра кадра. */
function departAt(y: number, field: Rect): number {
  const depth = sceneDepth(field);
  const edges = roadEdges(y - field.y, field.width, depth);
  const mid = (edges.left + edges.right) / 2;
  return field.x + Math.min(field.width - 1, Math.max(0, mid));
}

function depthOf(w: number, h: number): number {
  return sceneDepth({ x: 0, y: 0, width: w, height: h });
}

function cell(x: number, y: number, w: number, fieldH: number): number {
  const depth = depthOf(w, fieldH);
  if (onRim(x, y, w, fieldH)) {
    return waterTone(x, y, true);
  }
  if (onRoad(x, y, w, depth)) {
    return roadTone(x, y, w, depth);
  }
  return lawnTone(x, y);
}

function onRoad(x: number, y: number, w: number, depth: number): boolean {
  const edges = roadEdges(y, w, depth);
  return x >= edges.left && x <= edges.right;
}

function roadTone(x: number, y: number, w: number, depth: number): number {
  const edges = roadEdges(y, w, depth);
  const span = Math.max(1, edges.right - edges.left);
  const u = (x - edges.left) / span;
  const rim = u < 0.07 || u > 0.93;
  return sandTone(x, y, !rim, false);
}

type Edges = { left: number; right: number };

function roadEdges(y: number, w: number, depth: number): Edges {
  const t = y / Math.max(1, depth);
  const pose = roadPose(Math.min(1, Math.max(0, t)));
  const midJag = (hash(3, y >> 3) % 5) - 2;
  const halfJag = (hash(9, y >> 2) % 5) - 2;
  const mid = pose.mid * w + midJag;
  const half = Math.max(6, pose.half * w + halfJag);
  return { left: mid - half, right: mid + half };
}

function roadPose(t: number): { mid: number; half: number } {
  const last = roadKeys[roadKeys.length - 1]!;
  if (t <= roadKeys[0]!.t) {
    return roadKeys[0]!;
  }
  if (t >= last.t) {
    return last;
  }
  for (let i = 1; i < roadKeys.length; i += 1) {
    const b = roadKeys[i]!;
    const a = roadKeys[i - 1]!;
    if (t > b.t) {
      continue;
    }
    const u = smooth((t - a.t) / (b.t - a.t));
    return {
      mid: a.mid + (b.mid - a.mid) * u,
      half: a.half + (b.half - a.half) * u,
    };
  }
  return last;
}

function lawnTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 37 === 0) {
    return palette.grassDark;
  }
  if (n % 41 === 0) {
    return palette.grassDeep;
  }
  if (n % 29 === 0) {
    return palette.grassLite;
  }
  return palette.grass;
}

/** Зелень на скале: те же трава и светлый лист, что у мыса 2-2. */
function cliffGreen(x: number, y: number): number {
  const chunk = 2;
  const bx = Math.floor(x / chunk);
  const by = Math.floor(y / chunk);
  const patch = hash(bx, by);
  const lump = hash(bx + by, by * 5);
  if (lump % 11 === 0 || lump % 13 === 0) {
    return lump % 2 === 0 ? palette.grassLite : palette.grass;
  }
  if (patch % 5 === 0 || patch % 7 === 0) {
    return palette.leafLite;
  }
  if (patch % 3 === 0) {
    return palette.grassLite;
  }
  return patch % 2 === 0 ? palette.grass : palette.grassLite;
}

function capTone(x: number, y: number, crest: boolean): number {
  const n = hash(x, y);
  if (crest) {
    return n % 3 === 0 ? palette.grassLite : palette.grass;
  }
  if (n % 8 === 0) {
    return palette.grassDark;
  }
  if (n % 13 === 0) {
    return palette.grassLite;
  }
  return palette.grass;
}

/**
 * Отвесные скалы широкой буквой V, почти на всю высоту неба.
 * Шапка травой, под ней голая стена, нижние две трети в зелени.
 */
function paintMountains(pix: Pix, horizon: number): void {
  if (horizon <= 4) {
    return;
  }
  let held = Math.round(veeHeight(0) * horizon);
  let run = 0;
  for (let x = 0; x < pix.w; x += 1) {
    const u = x / Math.max(1, pix.w - 1);
    const want = Math.round(veeHeight(u) * horizon);
    if (run <= 0) {
      held = stepRidge(held, want, x);
      run = 2 + (hash(x, 8) % 3);
    }
    run -= 1;
    paintSlope(pix, x, horizon, held);
  }
}

function stepRidge(held: number, want: number, x: number): number {
  const n = hash(x, 6);
  const delta = want - held;
  let step = 0;
  if (delta !== 0) {
    const mag = Math.abs(delta) > 8 ? 3 : 1 + (n % 2);
    step = Math.sign(delta) * Math.min(Math.abs(delta), mag);
  } else if (n % 9 === 0) {
    step = n % 2 === 0 ? 1 : -1;
  }
  return Math.max(4, held + step);
}

function veeHeight(u: number): number {
  const fromMid = Math.abs(u - 0.5) * 2;
  const arm = fade(fromMid, 0.22, 1);
  const peak = u > 0.5 ? 0.9 : 0.94;
  return 0.62 + (peak - 0.62) * arm;
}

function paintSlope(pix: Pix, x: number, horizon: number, h: number): void {
  const jag = (hash(x >> 2, 5) % 5) - 2;
  const rockEnd = Math.min(h - 3, Math.max(4, Math.round(h / 3) + jag));
  const top = horizon - h;
  const cap = Math.max(2, Math.min(rockEnd - 2, 4));
  for (let y = top; y < horizon; y += 1) {
    const fromTop = y - top;
    let color: number;
    if (fromTop === 0) {
      color = palette.grassDeep;
    } else if (fromTop < cap) {
      color = capTone(x, y, fromTop < 2);
    } else if (fromTop < rockEnd) {
      color = fromTop === cap ? palette.cliffDark : cliffTone(x, y);
    } else {
      color = fromTop === rockEnd ? palette.grassDeep : cliffGreen(x, y);
    }
    pix.px(x, y, color);
  }
}

function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function fade(t: number, a: number, b: number): number {
  return smooth((t - a) / Math.max(1e-4, b - a));
}
