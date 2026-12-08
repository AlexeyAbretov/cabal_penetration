import { hash, Pix } from './pix';

/** Здесь пиксель ещё можно красить или вырезать. */
export type PixSolid = (pix: Pix, x: number, y: number) => boolean;

export type CrackInk = {
  line: number;
  across: number;
  /** Если задан, каждый третий шаг красит пиксель снизу. */
  below?: number;
};

/**
 * Ломаная трещина. `minSteps` 1 оставляет точку даже при нулевой длине,
 * как у ящика.
 */
export function crack(
  pix: Pix,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  solid: PixSolid,
  ink: CrackInk,
  minSteps = 0,
): void {
  const span = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  const steps = Math.max(span, minSteps);
  if (steps < 1) {
    return;
  }
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t + ((hash(i, x0) % 3) - 1));
    const y = Math.round(y0 + (y1 - y0) * t + ((hash(y0, i) % 3) - 1));
    if (!solid(pix, x, y)) {
      continue;
    }
    pix.px(x, y, ink.line);
    if (solid(pix, x + 1, y) && hash(x, y) % 2 === 0) {
      pix.px(x + 1, y, ink.across);
    }
    if (
      ink.below !== undefined &&
      solid(pix, x, y + 1) &&
      hash(y, x) % 3 === 0
    ) {
      pix.px(x, y + 1, ink.below);
    }
  }
}

/** Тёмное пятно эллипсом. Чётный хеш берёт `even`, нечётный — `odd`. */
export function scratch(
  pix: Pix,
  cx: number,
  cy: number,
  rw: number,
  rh: number,
  solid: PixSolid,
  even: number,
  odd: number,
): void {
  for (let dy = -rh; dy <= rh; dy += 1) {
    for (let dx = -rw; dx <= rw; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (!solid(pix, x, y)) {
        continue;
      }
      const e = (dx * dx) / (rw * rw) + (dy * dy) / (rh * rh);
      if (e > 1) {
        continue;
      }
      pix.px(x, y, hash(x, y) % 2 === 0 ? even : odd);
    }
  }
}

/**
 * Вырез эллипса. `each` проверяет краску в каждой точке, не только в центре.
 */
export function gouge(
  pix: Pix,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  solid: PixSolid,
  each: boolean,
): void {
  if (!solid(pix, Math.round(cx), Math.round(cy))) {
    return;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const e = (dx * dx) / rx2 + (dy * dy) / ry2;
      if (e > 1 || (each && !solid(pix, x, y))) {
        continue;
      }
      if (e > 0.72 && hash(x, y) % 3 === 0) {
        continue;
      }
      pix.erase(x, y);
    }
  }
}
