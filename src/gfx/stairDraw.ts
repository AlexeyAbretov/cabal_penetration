import { stair } from '../constants';
import { palette } from '../palette';
import { drawFacadeRemains, remainsHeight } from './buildings';
import { hash, Pix } from './pix';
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

/** Тёмные сколы на поверхности, без erase. */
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
