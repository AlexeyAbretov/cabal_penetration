import { hash, Pix, stamp } from '../../../gfx/pix';
import type { Ground } from '../../../ground';
import { sceneDepth, type Rect } from '../../../layout';
import { palette } from '../../../palette';
import {
  cliffTone,
  paintRidge,
  paintStack,
  ridgeFoot,
  ridgeSurfaceTone,
  stackFoot,
  type RidgeView,
} from './headland';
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
} from './shore';

/**
 * Земля 2-2. Тот же мыс, что справа на 2-1, уже близко.
 * Море слева, в нём мелкая скала. Пляж ниже слева и выше справа.
 * Мыс справа в лесу; левый склон у моря без крон, до воды — скала.
 * Деревьев, домов и стены на этом слое нет.
 */
const nearRidge: RidgeView = {
  from: 0.3,
  to: 1.18,
  u0: 0,
  u1: 1,
  rise: 0.62,
  wall: 0.2,
  foot: 0.07,
  forest: 'mass',
  /** Левый край крон: примерно как на референсе, не до пены. */
  forestRidgeT: 0.24,
  forestBright: true,
};

/** Правый край берега у скалы. Дальше вода уже подошвы. Доля ширины. */
const seaFront = 0.39;

export function coveGround(): Ground {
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
  if (skyH > 0) {
    stamp(pix, paintBeachSky(w, skyH), 0, 0);
  }
  if (fieldH > 0) {
    stamp(pix, paintField(w, fieldH), 0, skyH);
  }
  paintRidge(pix, skyH, nearRidge);
  paintStack(pix, skyH);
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
  if (stackFoot(local.x, local.y, local.w, depth)) {
    return false;
  }
  if (ridgeFoot(local.x, local.y, local.w, depth, nearRidge)) {
    return false;
  }
  return isOpenWater(seaAt(local.x, local.y, local.w, depth));
}

type Sea = 'deep' | 'shallow' | 'foam' | 'wet' | null;

function cell(x: number, y: number, w: number, depth: number): number {
  if (stackFoot(x, y, w, depth)) {
    return cliffTone(x, y);
  }
  if (ridgeFoot(x, y, w, depth, nearRidge)) {
    return ridgeSurfaceTone(x, y, w, depth, nearRidge);
  }
  const sea = seaAt(x, y, w, depth);
  if (sea === 'deep' || sea === 'shallow') {
    return waterTone(x, y, sea === 'shallow');
  }
  if (sea === 'foam') {
    return foamTone(x, y);
  }
  if (sea === 'wet') {
    return wetTone(x, y);
  }
  if (shelfFace(x, y, w, depth)) {
    return palette.sandDark;
  }
  const high = x > shelfEdge(y, w, depth);
  const damp = !high && y < depth * 0.36;
  return sandTone(x, y, high, damp);
}

function openSand(x: number, y: number, w: number, depth: number): boolean {
  if (stackFoot(x, y, w, depth) || ridgeFoot(x, y, w, depth, nearRidge)) {
    return false;
  }
  if (seaAt(x, y, w, depth) !== null) {
    return false;
  }
  return !shelfFace(x, y, w, depth);
}

/**
 * Море слева глубокое и сходит на нет к солдату.
 * У скалы берег поднимается к подошве, как на 2-1, и не режет стену.
 */
function seaAt(x: number, y: number, w: number, depth: number): Sea {
  const reach = seaReach(x, w, depth);
  if (reach <= 2 || y > reach + 4) {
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

/** Глубина воды в этой колонке. У мыса она падает до нуля. */
function seaReach(x: number, w: number, depth: number): number {
  const front = seaFront * w;
  const toe = nearRidge.from * w;
  if (x > front) {
    return -1;
  }
  const jag = (hash(5, x >> 2) % 7) - 3;
  if (x >= toe) {
    const span = Math.max(1, front - toe);
    const t = (x - toe) / span;
    return depth * 0.08 * (1 - t) + jag;
  }
  const t = x / Math.max(1, toe);
  return depth * (0.42 - t * 0.34) + jag;
}

/**
 * Уклон пляжа: справа выше, слева ниже, к морю.
 * Ближе к солдату низкий берег шире. Тёмная кромка только вдали.
 */
function shelfEdge(y: number, w: number, depth: number): number {
  const t = Math.min(1.25, y / Math.max(1, depth));
  const jag = (hash(9, y >> 3) % 9) - 4;
  return w * (0.32 + 0.28 * t) + jag;
}

function shelfFace(x: number, y: number, w: number, depth: number): boolean {
  const t = y / Math.max(1, depth);
  if (t > 0.5) {
    return false;
  }
  const edge = shelfEdge(y, w, depth);
  const band = Math.max(3, Math.round(10 * (1 - t / 0.5)));
  return x < edge && x > edge - band;
}
