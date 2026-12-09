import { palette } from '../palette';
import { hash, lerpColor, Pix } from './pix';

type Ink = {
  face: number;
  mid: number;
  shade: number;
  bark: number;
  meat: number;
};

/**
 * Одна вертикальная ветка из воды.
 * Целая, пока жива. Слом оставляет короткий торчок над водой.
 * Толщина берётся из ширины кадра. Наклон и рваный верх — из seed.
 * У воды кромка волнистая и темнее.
 */
export function paintStick(
  w: number,
  h: number,
  stage: number,
  flash: boolean,
  seed: number,
): Pix {
  const pix = new Pix(w, h);
  const ink = colors(flash);
  const bot = h - 1;
  const band = Math.max(4, Math.round(h * 0.16));
  const nub = Math.max(4, Math.round(h * 0.1));
  const top =
    stage === 0
      ? Math.round(h * (0.06 + (hash(seed, 1) % 8) / 100))
      : h - band - nub;
  const room = Math.max(1, Math.floor((w - 2) / 6));
  const leanAmp = Math.min(3, room);
  const thick = Math.max(2, w - leanAmp * 2);
  shaft(pix, w, top, bot, thick, leanAmp, ink, seed);
  waterline(pix, seed, flash);
  return pix;
}

function colors(flash: boolean): Ink {
  if (flash) {
    const ink = palette.ink;
    return { face: ink, mid: ink, shade: ink, bark: ink, meat: ink };
  }
  return {
    face: palette.dirtLite,
    mid: palette.woodLite,
    shade: palette.wood,
    bark: palette.woodDark,
    meat: palette.cream,
  };
}

function shaft(
  pix: Pix,
  w: number,
  top: number,
  bot: number,
  thick: number,
  leanAmp: number,
  ink: Ink,
  seed: number,
): void {
  const dir = hash(seed, 2) % 2 === 0 ? 1 : -1;
  const lean = dir * (1 + (hash(seed, 3) % Math.max(1, leanAmp)));
  const span = Math.max(1, bot - top);
  const half = (thick - 1) / 2;
  for (let y = top - 2; y <= bot; y += 1) {
    const t = Math.min(1, Math.max(0, (y - top) / span));
    const swell = (hash(y >> 2, seed + 4) % 3) - 1;
    const cx = Math.round(w * 0.5 + lean * (1 - t));
    const left = Math.round(cx - half);
    const right = left + thick - 1 + swell;
    for (let x = left; x <= right; x += 1) {
      const rise = hash(x + seed, 9) % 4;
      if (y < top - rise) {
        continue;
      }
      pix.px(x, y, tone(x, y, left, right, top, ink, seed));
    }
  }
}

function tone(
  x: number,
  y: number,
  left: number,
  right: number,
  top: number,
  ink: Ink,
  seed: number,
): number {
  const span = Math.max(1, right - left);
  const u = (x - left) / span;
  if (y <= top + 1 && u > 0.15 && u < 0.85) {
    return hash(x, y) % 2 === 0 ? ink.meat : ink.mid;
  }
  if (u <= 0.08 || u >= 0.92) {
    return ink.bark;
  }
  if (u >= 0.72) {
    return ink.shade;
  }
  if (u <= 0.28) {
    return ink.face;
  }
  const scar = hash(x, seed + 11) % 7 === 0 && hash(y >> 1, x) % 3 === 0;
  if (scar) {
    return ink.shade;
  }
  return hash(x, y >> 3) % 6 === 0 ? ink.mid : ink.face;
}

function waterline(pix: Pix, seed: number, flash: boolean): void {
  const band = Math.max(4, Math.round(pix.h * 0.16));
  const top = pix.h - band;
  for (let x = 0; x < pix.w; x += 1) {
    const wobble = (hash(x + (seed % 997), 3) % 5) - 2;
    const edge = top + wobble;
    for (let y = top; y < pix.h; y += 1) {
      const i = (y * pix.w + x) * 4;
      if (pix.data[i + 3]! < 128) {
        continue;
      }
      const depth = (y - edge) / band;
      if (depth <= 0) {
        continue;
      }
      if (depth > 0.72) {
        pix.erase(x, y);
        continue;
      }
      if (flash || depth <= 0.28) {
        continue;
      }
      const color =
        (pix.data[i]! << 16) | (pix.data[i + 1]! << 8) | pix.data[i + 2]!;
      pix.px(x, y, lerpColor(color, palette.line, depth * 0.45));
    }
  }
}
