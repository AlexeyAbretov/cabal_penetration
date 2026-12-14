import { wall } from '../../../constants';
import { hash, Pix, stamp } from '../../../gfx/pix';
import type { Ground } from '../../../ground';
import { sceneDepth, type Rect } from '../../../layout';
import { palette } from '../../../palette';
import { screenPixel } from '../../../screen';
import { paintTreeline } from './treeline';
import {
  beachLocal,
  fillSolid,
  foamTone,
  paintTufts,
  sampleBeach,
  waterTone,
} from './shore';

/**
 * Земля 2-4. Внизу трава: дорожка и такая же полоса поля.
 * Дальше озеро почти до горизонта.
 * Слева и справа суша с травой уходит по диагонали, берег рваный.
 * Справа вода за краем кадра выше. У края кромки нет.
 * Над озером газон. Вилла стоит отдельным домом, не в этой заливке.
 * За горизонтом лес, внизу только кусты, неба нет.
 * Стены на этом слое нет.
 */

/** Газон над озером, доля опорной глубины. Подошва виллы. */
export const lakeYardShare = 0.16;

/** Слева диагональ доходит ниже по озеру. */
const diagLeft = 0.62;

/**
 * Справа суша кончается выше.
 * Ниже вода уходит за край кадра, эта полоса выше левой.
 */
const diagRight = 0.28;

/**
 * Доля озера от дальнего берега вниз, где сидит ватерлиния.
 * Верхняя вода: правый берег уже за краем, катер выходит по ней.
 */
const keelAlong = 0.34;

/** Ширина боковой суши у дальнего берега, доля ширины. */
const bankFrac = 0.22;

const foamPx = 2;
const shallowPx = 7;

type Kind = 'lawn' | 'deep' | 'shallow' | 'foam';

export function lakeGround(): Ground {
  return {
    backdrop: (width, skyH, fieldH) => paintBackdrop(width, skyH, fieldH),
    track: paintTrack,
    at: groundAt,
    water: waterAt,
    rails: () => ({ left: [], right: [], fit: 1 }),
  };
}

function paintBackdrop(w: number, skyH: number, fieldH: number): Pix {
  const pix = new Pix(w, Math.max(1, skyH + fieldH));
  if (fieldH > 0) {
    stamp(pix, paintField(w, fieldH), 0, skyH);
  }
  paintTreeline(pix, skyH);
  return pix;
}

function paintField(w: number, h: number): Pix {
  const pix = fillSolid(w, h, (x, y) => cell(x, y, w, h));
  paintTufts(pix, h, (x, y) => kindAt(x, y, w, h) !== 'lawn');
  return pix;
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  const pix = fillSolid(w, h, (x, y) => cell(x, fieldH + y, w, fieldH));
  paintTufts(pix, h, (x, y) => kindAt(x, fieldH + y, w, fieldH) !== 'lawn');
  return pix;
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
  return kindAt(local.x, local.y, local.w, local.h) !== 'lawn';
}

function cell(x: number, y: number, w: number, fieldH: number): number {
  const kind = kindAt(x, y, w, fieldH);
  if (kind === 'deep') {
    return waterTone(x, y, false);
  }
  if (kind === 'shallow') {
    return waterTone(x, y, true);
  }
  if (kind === 'foam') {
    return foamTone(x, y);
  }
  return lawnTone(x, y);
}

function kindAt(x: number, y: number, w: number, fieldH: number): Kind {
  const depth = depthOf(w, fieldH);
  const { bank, lakeEnd } = spans(fieldH, depth);
  const edge = edges(x, y, w, bank, lakeEnd);
  if (y >= edge.bottom || y < edge.top) {
    return 'lawn';
  }
  if (edge.left > 0 && x <= edge.left) {
    return 'lawn';
  }
  if (edge.right < w - 1 && x >= edge.right) {
    return 'lawn';
  }
  const dist = shoreDist(x, y, w, edge);
  if (dist < foamPx) {
    return 'foam';
  }
  if (dist < shallowPx) {
    return 'shallow';
  }
  return 'deep';
}

/**
 * Ближняя трава равна высоте дорожки и сидит у её края.
 * Озеро занимает поле от этой травы почти до горизонта.
 * Полоса над водой меряется опорной глубиной и с окном не растёт.
 */
function spans(
  fieldH: number,
  depth: number,
): { bank: number; lakeEnd: number } {
  const path = pathHeight();
  const grass = Math.min(path, Math.max(0, fieldH - 4));
  const lakeEnd = Math.max(grass, fieldH - grass);
  const limit = Math.min(fieldH, depth);
  let bank = Math.round(limit * lakeYardShare);
  if (lakeEnd - bank < 8) {
    bank = Math.max(0, lakeEnd - 8);
  }
  return { bank, lakeEnd };
}

type Edges = { left: number; right: number; top: number; bottom: number };

function edges(
  x: number,
  y: number,
  w: number,
  bank: number,
  lakeEnd: number,
): Edges {
  const top = bank + ((hash(x >> 2, 4) % 5) - 2);
  const bottom = nearShore(x, w, lakeEnd);
  return {
    left: sideReach(y, w, bank, lakeEnd, diagLeft, 5),
    right: w - 1 - sideReach(y, w, bank, lakeEnd, diagRight, 7),
    top,
    bottom,
  };
}

/**
 * Ближний берег. Небольшие изгибы по ширине.
 * Рваная кромка сидит уже на этой линии.
 */
function nearShore(x: number, w: number, lakeEnd: number): number {
  const u = x / Math.max(1, w - 1);
  const raw = lobe(u, 2, 13) * 6 + lobe(u, 5, 19) * 5;
  const bend = Math.max(-10, Math.min(10, raw));
  const jag = (hash(x >> 2, 9) % 5) - 2;
  return Math.round(lakeEnd + bend + jag);
}

/**
 * 0 — вода уходит за край кадра, берег здесь не рисуется.
 * Пока суша видна, кромка идёт по диагонали и ломается выемками.
 */
function sideReach(
  y: number,
  w: number,
  bank: number,
  lakeEnd: number,
  frac: number,
  seed: number,
): number {
  const span = Math.max(1, lakeEnd - bank);
  const t = (y - bank) / span;
  if (t >= frac) {
    return 0;
  }
  const u = t / frac;
  const base = w * bankFrac * (1 - u);
  const bend = shoreBend(u, seed, w) * exitFade(u);
  const jag = (hash(seed, y >> 3) % 11) - 5;
  const reach = Math.round(base + bend + jag);
  const cap = Math.max(0, Math.floor(w / 2) - 6);
  return Math.min(cap, Math.max(4, reach));
}

/** К концу диагонали изгиб сходит, чтобы берег не упирался в край кадра. */
function exitFade(u: number): number {
  if (u <= 0.7) {
    return 1;
  }
  const t = Math.min(1, (u - 0.7) / 0.3);
  return 1 - t * t * (3 - 2 * t);
}

/** Выемки и мысы видимого берега, в пикселях ширины. */
function shoreBend(u: number, seed: number, w: number): number {
  const slow = lobe(u, 3, seed) * w * 0.045;
  const fast = lobe(u, 6, seed + 11) * w * 0.025;
  return slow + fast;
}

function lobe(u: number, parts: number, seed: number): number {
  const scaled = Math.min(0.999, Math.max(0, u)) * parts;
  const i = Math.floor(scaled);
  const f = scaled - i;
  const s = f * f * (3 - 2 * f);
  const a = unitBend(i, seed);
  const b = unitBend(i + 1, seed);
  return a + (b - a) * s;
}

function unitBend(i: number, seed: number): number {
  return (hash(seed, i * 5 + 1) % 200) / 100 - 1;
}

/**
 * Пена только у суши. Край кадра, где вода уходит дальше,
 * в берег не считается.
 */
function shoreDist(x: number, y: number, w: number, edge: Edges): number {
  let dist = Math.min(y - edge.top, edge.bottom - 1 - y);
  if (edge.left > 0) {
    dist = Math.min(dist, x - edge.left);
  }
  if (edge.right < w - 1) {
    dist = Math.min(dist, edge.right - x);
  }
  return dist;
}

/** Высота дорожки. Такая же полоса травы лежит на поле над ней. */
function pathHeight(): number {
  return Math.max(1, Math.round(wall.path / screenPixel()));
}

function depthOf(w: number, h: number): number {
  return sceneDepth({ x: 0, y: 0, width: w, height: h });
}

/**
 * Доля поля, где киль катера сидит на открытой воде.
 */
export function lakeKeelShare(fieldW: number, fieldH: number): number {
  const depth = depthOf(fieldW, fieldH);
  const { bank, lakeEnd } = spans(fieldH, depth);
  const span = Math.max(1, lakeEnd - bank);
  return (bank + keelAlong * span) / Math.max(1, fieldH);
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
