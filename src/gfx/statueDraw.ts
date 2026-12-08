import { statue as statueStats } from '../constants';
import { palette } from '../palette';
import type { StatueVariant } from '../types';
import { drawFacadeRemains, remainsHeight } from './buildings';
import { crack as crackLine, scratch as scratchOval } from './crack';
import { Pix } from './pix';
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
  crackLine(pix, x0, y0, x1, y1, stone, {
    line: palette.line,
    across: palette.brickDark,
    below: palette.joint,
  });
}

function scratch(
  pix: Pix,
  cx: number,
  cy: number,
  rw: number,
  rh: number,
): void {
  scratchOval(pix, cx, cy, rw, rh, stone, palette.brickDark, palette.stoneBand);
}

function stone(pix: Pix, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= pix.w || y >= pix.h) {
    return false;
  }
  return pix.data[(y * pix.w + x) * 4 + 3]! > 16;
}
