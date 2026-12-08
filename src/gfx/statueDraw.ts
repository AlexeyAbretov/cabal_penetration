import { statue as statueStats } from '../constants';
import { palette } from '../palette';
import type { StatueVariant } from '../types';
import { drawFacadeRemains, remainsHeight } from './buildings';
import { hash, Pix } from './pix';
import { stampStatueSheet } from './statueSheet';

/** Лист и трещины. */
export function paintStatueFrame(
  w: number,
  h: number,
  variant: StatueVariant,
  stage = 0,
): Pix | null {
  const pix = stampStatueSheet(w, h, variant);
  if (!pix) {
    return null;
  }
  if (stage > 0) {
    applyStatueScar(pix, stage);
  }
  return pix;
}

export function statueRemainsHeight(facade: number): number {
  return remainsHeight(facade, statueStats.remains);
}

export function drawStatueRemains(src: Pix): Pix {
  return drawFacadeRemains(src, statueStats.remains);
}

/** Трещины по фигуре и постаменту. Без дыр. */
export function applyStatueScar(pix: Pix, stage: number): void {
  const w = pix.w;
  const h = pix.h;
  const mid = Math.round(w * 0.5);
  const plinth = Math.round(h * 0.72);
  const crown = Math.round(h * 0.08);
  crack(pix, mid, crown, mid, plinth);
  crack(pix, Math.round(w * 0.32), crown + 2, Math.round(w * 0.38), plinth);
  crack(pix, Math.round(w * 0.64), crown + 2, Math.round(w * 0.58), plinth);
  crack(pix, mid - 2, Math.round(h * 0.22), mid + 2, Math.round(h * 0.42));
  if (stage < 2) {
    return;
  }
  crack(
    pix,
    Math.round(w * 0.26),
    Math.round(h * 0.14),
    Math.round(w * 0.44),
    Math.round(h * 0.58),
  );
  crack(
    pix,
    Math.round(w * 0.58),
    Math.round(h * 0.12),
    Math.round(w * 0.74),
    Math.round(h * 0.56),
  );
  crack(pix, Math.round(w * 0.2), plinth, Math.round(w * 0.35), h - 2);
  crack(pix, Math.round(w * 0.66), plinth, Math.round(w * 0.8), h - 2);
  scratch(pix, mid, Math.round(h * 0.3), 3, 4);
  if (stage < 3) {
    return;
  }
  crack(
    pix,
    Math.round(w * 0.24),
    Math.round(h * 0.2),
    Math.round(w * 0.5),
    Math.round(h * 0.78),
  );
  crack(
    pix,
    Math.round(w * 0.52),
    Math.round(h * 0.18),
    Math.round(w * 0.78),
    Math.round(h * 0.76),
  );
  crack(pix, mid, crown, Math.round(w * 0.34), Math.round(h * 0.35));
  crack(pix, mid, crown, Math.round(w * 0.66), Math.round(h * 0.33));
  scratch(pix, Math.round(w * 0.38), Math.round(h * 0.45), 4, 5);
  scratch(pix, Math.round(w * 0.62), Math.round(h * 0.43), 4, 5);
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
