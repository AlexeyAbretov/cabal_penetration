import { hash, Pix } from '../../../gfx/pix';
import { palette } from '../../../palette';

/**
 * Один мыс на обе картинки пляжа.
 * 2-1 видит левый подъём: гребень у правого края.
 * 2-2 видит ту же гряду ближе, гребень уже внутри кадра.
 * Мелкая скала в море есть только на 2-2.
 */

export type RidgeView = {
  /** Левый край на экране, доля ширины. */
  from: number;
  /** Правый край. Больше 1 — гряда уходит за кадр. */
  to: number;
  /** Какой кусок профиля виден: 0 слева гряды, 1 справа. */
  u0: number;
  u1: number;
  /** Высота гребня, доля неба. */
  rise: number;
  /** Высота скальной стены от горизонта, доля неба. */
  wall: number;
  /** Подошва в песке у высокого места, доля опорной глубины. */
  foot: number;
};

const stackFrom = 0.055;
/** Правый край. Левый на месте, длина в 2.5 раза больше полосы 0.055..0.12. */
const stackTo = 0.26;
const stackRise = 0.15;
const stackFootFrac = 0.04;

function ridgeU(x: number, w: number, view: RidgeView): number | null {
  const x0 = view.from * w;
  const x1 = view.to * w;
  if (x < x0 || x >= x1) {
    return null;
  }
  const t = (x - x0) / Math.max(1, x1 - x0);
  const u = view.u0 + (view.u1 - view.u0) * t;
  if (u < 0 || u > 1) {
    return null;
  }
  return u;
}

/** Один холм: подъём слева, гребень, дальше гряда держит высоту. */
function hillHeight(u: number): number {
  const crest = 0.4;
  if (u <= crest) {
    const t = u / crest;
    return 0.08 + 0.92 * Math.sin(t * Math.PI * 0.5);
  }
  const t = (u - crest) / (1 - crest);
  return 1 - t * 0.35;
}

function ridgeColumn(u: number, x: number, skyH: number, rise: number): number {
  const j = (hash(x >> 2, 4) % 5) - 2;
  const h = hillHeight(u) * rise * skyH + j;
  return Math.max(0, Math.round(h / 3) * 3);
}

export function cliffTone(x: number, y: number): number {
  const n = hash(x, y);
  const streak = hash(x >> 2, 8) % 6 === 0;
  if (streak && n % 2 === 0) {
    return palette.cliffDark;
  }
  if (n % 9 === 0) {
    return palette.cliffLite;
  }
  if (y % 5 === 0 && n % 4 === 0) {
    return palette.cliffDark;
  }
  return palette.cliff;
}

function capTone(x: number, y: number, crest: boolean): number {
  const n = hash(x, y);
  if (crest) {
    return n % 3 === 0 ? palette.grassLite : palette.grass;
  }
  if (n % 13 === 0) {
    return palette.leafDark;
  }
  if (n % 7 === 0) {
    return palette.grassDark;
  }
  if (n % 10 === 0) {
    return palette.grassLite;
  }
  return palette.grass;
}

/** Скала подошвы. Низкий склон садится мельче, гребень — глубже. */
export function ridgeFoot(
  x: number,
  y: number,
  w: number,
  depth: number,
  view: RidgeView,
): boolean {
  const u = ridgeU(x, w, view);
  if (u === null || y < 0) {
    return false;
  }
  const foot = Math.round(view.foot * depth * Math.max(0.35, hillHeight(u)));
  return y < foot;
}

export function paintRidge(pix: Pix, horizon: number, view: RidgeView): void {
  if (horizon <= 0) {
    return;
  }
  for (let x = 0; x < pix.w; x += 1) {
    const u = ridgeU(x, pix.w, view);
    if (u === null) {
      continue;
    }
    const h = ridgeColumn(u, x, horizon, view.rise);
    if (h <= 0) {
      continue;
    }
    paintColumn(pix, x, horizon, h, view.wall);
  }
}

function paintColumn(
  pix: Pix,
  x: number,
  horizon: number,
  h: number,
  wall: number,
): void {
  const jag = (hash(x >> 3, 2) % 5) - 2;
  const rock = Math.min(h, Math.max(2, Math.round(horizon * wall) + jag));
  const top = horizon - h;
  for (let y = top; y < horizon; y += 1) {
    const fromTop = y - top;
    const inRock = fromTop >= h - rock;
    const crest = fromTop < h * 0.18;
    let color = inRock ? cliffTone(x, y) : capTone(x, y, crest);
    if (fromTop === 0) {
      color = inRock ? palette.cliffDark : palette.grassDeep;
    }
    pix.px(x, y, color);
  }
}

function stackSpan(w: number): { x0: number; x1: number } {
  return { x0: stackFrom * w, x1: stackTo * w };
}

export function stackFoot(
  x: number,
  y: number,
  w: number,
  depth: number,
): boolean {
  const { x0, x1 } = stackSpan(w);
  if (x < x0 || x >= x1 || y < 0) {
    return false;
  }
  const t = (x - x0) / Math.max(1, x1 - x0);
  return y < stackFootFrac * depth * archAt(t);
}

function stackSky(x: number, w: number, skyH: number): number {
  const { x0, x1 } = stackSpan(w);
  if (x < x0 || x >= x1) {
    return 0;
  }
  const t = (x - x0) / Math.max(1, x1 - x0);
  const h = archAt(t) * stackRise * skyH;
  const j = h > 4 ? (hash(x, 4) % 3) - 1 : 0;
  return Math.max(0, Math.round(h + j));
}

/** Силуэт 0..1. Гребень округлый, бока сходят к воде без отвеса. */
function archAt(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  const s = Math.sin(Math.PI * u);
  return s * s;
}

/** Мелкая скала в море. На 2-1 её ещё не видно. */
export function paintStack(pix: Pix, horizon: number): void {
  if (horizon <= 0) {
    return;
  }
  for (let x = 0; x < pix.w; x += 1) {
    const h = stackSky(x, pix.w, horizon);
    if (h <= 0) {
      continue;
    }
    const top = horizon - h;
    const green = Math.min(3, Math.max(1, Math.round(h * 0.22)));
    for (let y = top; y < horizon; y += 1) {
      const cap = y < top + green && h > 8;
      let color = cap ? capTone(x, y, true) : cliffTone(x, y);
      if (y === top) {
        color = cap ? palette.grassDeep : palette.cliffDark;
      }
      pix.px(x, y, color);
    }
  }
}
