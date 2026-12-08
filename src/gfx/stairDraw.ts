import { stair } from '../constants';
import { palette } from '../palette';
import { drawFacadeRemains, remainsHeight } from './buildings';
import { crack as crackLine, scratch as scratchOval } from './crack';
import { Pix } from './pix';
import { stampStairSheet } from './stairSheet';

/** Лист и трещины. */
export function paintStairFrame(w: number, h: number, stage = 0): Pix | null {
  const pix = stampStairSheet(w, h);
  if (!pix) {
    return null;
  }
  if (stage > 0) {
    applyStairScar(pix, stage);
  }
  return pix;
}

export function stairRemainsHeight(facade: number): number {
  return remainsHeight(facade, stair.remains);
}

export function drawStairRemains(src: Pix): Pix {
  return drawFacadeRemains(src, stair.remains);
}

/** Трещины гуще к третьей стадии. Бока — открытый борт и стена. Без дыр. */
export function applyStairScar(pix: Pix, stage: number): void {
  const w = pix.w;
  const h = pix.h;
  const railX = Math.max(2, Math.round(w * 0.12));
  const wallX = Math.min(w - 3, Math.round(w * 0.88));
  crack(
    pix,
    Math.round(w * 0.22),
    Math.round(h * 0.28),
    Math.round(w * 0.48),
    Math.round(h * 0.62),
  );
  crack(pix, railX, Math.round(h * 0.38), railX + 2, Math.round(h * 0.72));
  crack(pix, wallX, Math.round(h * 0.32), wallX - 2, Math.round(h * 0.78));
  if (stage < 2) {
    return;
  }
  crack(
    pix,
    Math.round(w * 0.58),
    Math.round(h * 0.22),
    Math.round(w * 0.34),
    Math.round(h * 0.55),
  );
  crack(
    pix,
    Math.round(w * 0.14),
    Math.round(h * 0.48),
    Math.round(w * 0.4),
    Math.round(h * 0.82),
  );
  crack(pix, railX + 1, Math.round(h * 0.18), railX + 4, Math.round(h * 0.52));
  crack(pix, wallX - 1, Math.round(h * 0.2), wallX - 4, Math.round(h * 0.58));
  scratch(pix, railX, Math.round(h * 0.55), 3, 5);
  if (stage < 3) {
    return;
  }
  crack(
    pix,
    Math.round(w * 0.72),
    Math.round(h * 0.36),
    Math.round(w * 0.52),
    Math.round(h * 0.78),
  );
  crack(
    pix,
    Math.round(w * 0.38),
    Math.round(h * 0.12),
    Math.round(w * 0.56),
    Math.round(h * 0.42),
  );
  crack(pix, railX, Math.round(h * 0.62), railX + 3, Math.round(h * 0.9));
  crack(pix, wallX, Math.round(h * 0.48), wallX - 3, Math.round(h * 0.88));
  crack(
    pix,
    railX + 2,
    Math.round(h * 0.25),
    Math.round(w * 0.35),
    Math.round(h * 0.62),
  );
  crack(
    pix,
    wallX - 2,
    Math.round(h * 0.22),
    Math.round(w * 0.62),
    Math.round(h * 0.65),
  );
  scratch(pix, Math.round(w * 0.45), Math.round(h * 0.5), 4, 6);
  scratch(pix, wallX - 2, Math.round(h * 0.42), 3, 6);
  scratch(pix, railX + 1, Math.round(h * 0.44), 3, 5);
  scratch(pix, Math.round(w * 0.28), Math.round(h * 0.66), 5, 4);
}

function crack(pix: Pix, x0: number, y0: number, x1: number, y1: number): void {
  crackLine(pix, x0, y0, x1, y1, stone, {
    line: palette.line,
    across: palette.brickDark,
    below: palette.joint,
  });
}

/** Тёмные сколы на поверхности, без erase. */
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
