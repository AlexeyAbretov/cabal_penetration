import { palette } from '../palette';
import { hash, lerpColor, Pix } from './pix';

type Beam = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  thick: number;
};

type Ink = {
  face: number;
  mid: number;
  shade: number;
  bark: number;
  meat: number;
};

/**
 * Толстое сломанное дерево для водоёма.
 * Стоячий обломок с рваным верхом и корой, бревно наискось в воду.
 * Одна стадия: целое, затем короткий обломок в воде.
 * Рисунок берётся из seed. У воды кромка волнистая и темнее.
 */
export function paintLog(
  w: number,
  h: number,
  stage: number,
  flash: boolean,
  seed: number,
): Pix {
  const pix = new Pix(w, h);
  const ink = colors(flash);
  const dir = hash(seed, 1) % 2 === 0 ? 1 : -1;
  const cx = w * (dir > 0 ? 0.7 : 0.3) + ((hash(seed, 2) % 7) - 3);
  const thick = Math.max(8, Math.round(h * 0.28));
  const top = Math.round(h * (0.05 + (hash(seed, 3) % 6) / 100));
  const bot = h - 1;
  const fallen = lean(w, h, seed, dir, cx, top, thick);
  if (stage === 0) {
    stump(pix, cx, top, bot, thick, ink, seed);
    limb(pix, fallen, h, ink, seed, 0, 1, true);
    limb(pix, knot(fallen, seed), h, ink, seed, 0, 1, true);
  } else {
    const cut = top + Math.round((bot - top) * 0.62);
    stump(pix, cx, cut, bot, thick, ink, seed);
    limb(pix, fallen, h, ink, seed, 0, 0.2, true);
  }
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

function lean(
  w: number,
  h: number,
  seed: number,
  dir: number,
  cx: number,
  top: number,
  stumpThick: number,
): Beam {
  return {
    x0: dir > 0 ? w * 0.05 : w * 0.95,
    y0: h * (0.78 + (hash(seed, 4) % 10) / 100),
    x1: cx,
    y1: top + h * (0.2 + (hash(seed, 5) % 8) / 100),
    thick: Math.max(stumpThick + 2, Math.round(h * 0.32)),
  };
}

function knot(beam: Beam, seed: number): Beam {
  const t = 0.42 + (hash(seed, 6) % 16) / 100;
  const x = beam.x0 + (beam.x1 - beam.x0) * t;
  const y = beam.y0 + (beam.y1 - beam.y0) * t;
  const side = hash(seed, 7) % 2 === 0 ? -1 : 1;
  return {
    x0: x,
    y0: y,
    x1: x + side * beam.thick * 0.9,
    y1: y + beam.thick * (1.1 + (hash(seed, 8) % 5) / 10),
    thick: Math.max(4, Math.round(beam.thick * 0.36)),
  };
}

/** Стоячий обломок. Верх рваный, бока гуляют, кора — штрихи вдоль. */
function stump(
  pix: Pix,
  cx: number,
  top: number,
  bot: number,
  thick: number,
  ink: Ink,
  seed: number,
): void {
  const half = thick / 2;
  const left0 = Math.round(cx - half);
  const right0 = Math.round(cx + half);
  const knotY = top + Math.round((bot - top) * 0.46);
  for (let x = left0 - 2; x <= right0 + 2; x += 1) {
    const rise = hash(x, seed) % 6;
    const y0 = top - rise;
    for (let y = y0; y <= bot; y += 1) {
      const band = y >> 2;
      const left = left0 + ((hash(band, seed) % 5) - 2);
      const right = right0 + ((hash(band, seed + 4) % 5) - 2);
      if (x < left || x > right) {
        continue;
      }
      pix.px(x, y, stumpTone(x, y, left, right, top, knotY, ink, seed));
    }
  }
}

function stumpTone(
  x: number,
  y: number,
  left: number,
  right: number,
  top: number,
  knotY: number,
  ink: Ink,
  seed: number,
): number {
  const edge = x <= left || x >= right;
  const broken = y < top + 2 && !edge;
  if (broken) {
    return hash(x, y) % 3 === 0 ? ink.mid : ink.meat;
  }
  if (edge) {
    return ink.bark;
  }
  const knot =
    Math.abs(x - (left + right) / 2) <= 2 && Math.abs(y - knotY) <= 2;
  if (knot && hash(x, y) % 3 !== 0) {
    return ink.bark;
  }
  const scar = hash(x, seed + 11) % 5 === 0 && hash(y >> 1, x) % 4 !== 0;
  if (scar) {
    return ink.shade;
  }
  if (x <= left + 2) {
    return ink.face;
  }
  if (x >= right - 2) {
    return ink.shade;
  }
  return hash(x, y >> 3) % 6 === 0 ? ink.mid : ink.face;
}

function limb(
  pix: Pix,
  beam: Beam,
  h: number,
  ink: Ink,
  seed: number,
  t0: number,
  t1: number,
  nose: boolean,
): void {
  const dx = beam.x1 - beam.x0;
  const dy = beam.y1 - beam.y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(1, Math.round(len));
  const i0 = Math.round(steps * t0);
  const i1 = Math.round(steps * t1);
  for (let i = i0; i <= i1; i += 1) {
    const t = i / steps;
    const x = beam.x0 + dx * t;
    const y = beam.y0 + dy * t;
    const chunk = hash(i >> 3, seed) % 5;
    let r = (beam.thick / 2) * (0.9 + chunk * 0.05);
    if (nose && t1 - t < 0.08) {
      r *= 0.55 + (hash(i, seed) % 3) * 0.2;
    }
    if (t - t0 < 0.1) {
      r *= 0.62 + (hash(i, seed + 2) % 3) * 0.16;
    }
    r = dipped(y, h, r);
    coat(pix, x, y, nx, ny, r, ink, seed, i, nose && i > i1 - 4);
  }
}

function coat(
  pix: Pix,
  x: number,
  y: number,
  nx: number,
  ny: number,
  r: number,
  ink: Ink,
  seed: number,
  step: number,
  meat: boolean,
): void {
  const half = Math.ceil(r);
  for (let s = -half; s <= half; s += 1) {
    if (Math.abs(s) > r) {
      continue;
    }
    const px = Math.round(x + nx * s);
    const py = Math.round(y + ny * s);
    const up = ny * s;
    const rim = Math.abs(s) > r - 1.4;
    const grain = hash(Math.round(s * 2) + (seed % 30), step >> 1) % 5 === 0;
    let color = ink.face;
    if (meat && Math.abs(s) < r * 0.45) {
      color = ink.meat;
    } else if (rim) {
      color = ink.bark;
    } else if (grain) {
      color = ink.shade;
    } else if (up < -r * 0.42) {
      color = ink.mid;
    } else if (up > r * 0.38) {
      color = ink.shade;
    }
    pix.px(px, py, color);
  }
}

function dipped(y: number, h: number, r: number): number {
  const band = Math.max(4, h * 0.16);
  const above = h - 1 - y;
  if (above >= band) {
    return r;
  }
  const k = Math.max(0, above) / band;
  return Math.max(1, r * (0.78 + 0.22 * k));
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
