import { arch } from '../constants';
import { palette } from '../palette';
import { drawFacadeRemains, remainsHeight } from './buildings';
import { hash, Pix } from './pix';
import { stampArchSheet } from './archSheet';

/** Лист и трещины. */
export function paintArchFrame(w: number, h: number, stage = 0): Pix | null {
  const pix = stampArchSheet(w, h);
  if (!pix) {
    return null;
  }
  if (stage > 0) {
    applyArchScar(pix, stage);
  }
  return pix;
}

export function archRemainsHeight(facade: number): number {
  return remainsHeight(facade, arch.remains);
}

export function drawArchRemains(src: Pix): Pix {
  return drawFacadeRemains(src, arch.remains);
}

/**
 * Трещины гуще к третьей стадии. Левый и правый столб, свод и перемычка.
 * Без дыр.
 */
export function applyArchScar(pix: Pix, stage: number): void {
  const w = pix.w;
  const h = pix.h;
  const leftX = Math.max(2, Math.round(w * 0.12));
  const rightX = Math.min(w - 3, Math.round(w * 0.88));
  const mid = Math.round(w * 0.5);
  const crown = Math.round(h * 0.1);
  crack(pix, leftX, Math.round(h * 0.26), leftX + 1, Math.round(h * 0.82));
  crack(pix, rightX, Math.round(h * 0.24), rightX - 1, Math.round(h * 0.84));
  crack(pix, mid, crown, mid, Math.round(h * 0.2));
  crack(pix, leftX + 1, Math.round(h * 0.42), mid - 2, Math.round(h * 0.52));
  crack(pix, rightX - 1, Math.round(h * 0.4), mid + 2, Math.round(h * 0.5));
  if (stage < 2) {
    return;
  }
  crack(
    pix,
    Math.round(w * 0.3),
    Math.round(h * 0.18),
    Math.round(w * 0.46),
    Math.round(h * 0.62),
  );
  crack(
    pix,
    Math.round(w * 0.56),
    Math.round(h * 0.16),
    Math.round(w * 0.7),
    Math.round(h * 0.6),
  );
  crack(pix, leftX + 2, crown + 2, rightX - 2, Math.round(h * 0.14));
  crack(
    pix,
    leftX + 2,
    Math.round(h * 0.52),
    Math.round(w * 0.38),
    Math.round(h * 0.72),
  );
  crack(
    pix,
    rightX - 2,
    Math.round(h * 0.5),
    Math.round(w * 0.62),
    Math.round(h * 0.74),
  );
  scratch(pix, leftX, Math.round(h * 0.48), 3, 4);
  scratch(pix, rightX, Math.round(h * 0.46), 3, 4);
  if (stage < 3) {
    return;
  }
  crack(
    pix,
    Math.round(w * 0.22),
    Math.round(h * 0.32),
    Math.round(w * 0.42),
    Math.round(h * 0.78),
  );
  crack(
    pix,
    Math.round(w * 0.6),
    Math.round(h * 0.3),
    Math.round(w * 0.78),
    Math.round(h * 0.76),
  );
  crack(pix, mid - 1, crown, mid + 1, Math.round(h * 0.28));
  crack(pix, leftX, Math.round(h * 0.58), mid, Math.round(h * 0.4));
  crack(pix, rightX, Math.round(h * 0.56), mid, Math.round(h * 0.38));
  crack(
    pix,
    Math.round(w * 0.34),
    Math.round(h * 0.12),
    Math.round(w * 0.66),
    Math.round(h * 0.1),
  );
  scratch(pix, leftX + 1, Math.round(h * 0.36), 3, 5);
  scratch(pix, rightX - 1, Math.round(h * 0.34), 3, 5);
  scratch(pix, mid, Math.round(h * 0.14), 5, 3);
  scratch(pix, Math.round(w * 0.5), Math.round(h * 0.62), 4, 5);
}

function crack(pix: Pix, x0: number, y0: number, x1: number, y1: number): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (steps < 1) {
    return;
  }
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t + ((hash(i, x0) % 3) - 1));
    const y = Math.round(y0 + (y1 - y0) * t + ((hash(y0, i) % 3) - 1));
    if (!stone(pix, x, y)) {
      continue;
    }
    pix.px(x, y, palette.line);
    if (stone(pix, x + 1, y) && hash(x, y) % 2 === 0) {
      pix.px(x + 1, y, palette.brickDark);
    }
    if (stone(pix, x, y + 1) && hash(y, x) % 3 === 0) {
      pix.px(x, y + 1, palette.joint);
    }
  }
}

function scratch(
  pix: Pix,
  cx: number,
  cy: number,
  rw: number,
  rh: number,
): void {
  for (let dy = -rh; dy <= rh; dy += 1) {
    for (let dx = -rw; dx <= rw; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (!stone(pix, x, y)) {
        continue;
      }
      const e = (dx * dx) / (rw * rw) + (dy * dy) / (rh * rh);
      if (e > 1) {
        continue;
      }
      pix.px(
        x,
        y,
        hash(x, y) % 2 === 0 ? palette.brickDark : palette.stoneBand,
      );
    }
  }
}

function stone(pix: Pix, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= pix.w || y >= pix.h) {
    return false;
  }
  return pix.data[(y * pix.w + x) * 4 + 3]! > 16;
}
