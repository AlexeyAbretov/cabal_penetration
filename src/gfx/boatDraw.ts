import { palette } from '../palette';
import type { BoatFace } from '../types';
import { hash, Pix } from './pix';

const floorTones = new Set<number>([
  palette.dirtLite,
  palette.brass,
  palette.woodLite,
  palette.cream,
]);

/**
 * Деревянная лодка с высокого края: жёлтый настил, борт у песка.
 * Нос справа, влево — зеркало. turn — градусы по часовой,
 * плюс опускает нос. Целая, потом дыры, потом рваный борт.
 * Слом оставляет доски. Силуэт один, мелочь берётся из seed.
 * Низ кадра — самая нижняя точка корпуса, она садится на песок.
 */
export function paintBoat(
  w: number,
  h: number,
  stage: number,
  seed: number,
  face: BoatFace,
  turn = 0,
): Pix {
  const pix = new Pix(Math.max(8, w), Math.max(8, h));
  if (stage >= 3) {
    wreck(pix, seed);
  } else {
    hull(pix, stage, seed);
  }
  const faced = face === 'left' ? mirror(pix) : pix;
  return spin(faced, turn);
}

/**
 * Кадр после поворота. Тот же размер, что вернёт paintBoat:
 * прямоугольник ложится целиком, низ — на подошву.
 */
export function boatFrame(
  w: number,
  h: number,
  turn: number,
): { w: number; h: number } {
  const rad = (normTurn(turn) * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    w: Math.max(1, Math.ceil(w * c + h * s)),
    h: Math.max(1, Math.ceil(w * s + h * c)),
  };
}

function hull(pix: Pix, stage: number, seed: number): void {
  const w = pix.w;
  const h = pix.h;
  const pad = Math.max(2, Math.round(w * 0.03));
  const x0 = pad;
  const x1 = w - 1 - pad;
  const span = Math.max(1, x1 - x0);
  const foot = h - 2;
  const wall = Math.max(3, Math.round(h * 0.14));
  const reach = Math.max(8, Math.round(h * 0.36));
  const mid = keel(foot, wall, reach);
  for (let x = x0; x <= x1; x += 1) {
    const t = (x - x0) / span;
    const b = beam(t);
    paintColumn(pix, x, t, b, mid, foot, wall, reach, seed);
  }
  transom(pix, x0, mid, foot, wall, reach, seed);
  if (stage >= 1) {
    punch(pix, 0.34, 0.42, 0.07, 0.16, seed, 1);
    punch(pix, 0.68, 0.5, 0.05, 0.12, seed, 2);
  }
  if (stage >= 2) {
    punch(pix, 0.5, 0.46, 0.1, 0.22, seed, 3);
    breach(pix, seed);
  }
}

/**
 * 0 у кормы, 1 у носа. План: транец, широкая середина, острый нос.
 * Это ширина настила, не высота борта.
 */
function beam(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  const nose = Math.pow(1 - u, 0.48);
  const flare = 0.64 + 0.36 * Math.sin(Math.min(1, u / 0.22) * Math.PI * 0.5);
  return nose * flare;
}

/** Середина настила, чтобы самый широкий борт сел на низ кадра. */
function keel(foot: number, wall: number, reach: number): number {
  let maxB = 0;
  for (let i = 0; i <= 40; i += 1) {
    maxB = Math.max(maxB, beam(i / 40));
  }
  const half = Math.round(maxB * reach);
  const thick = Math.max(2, Math.round(wall * (0.45 + 0.55 * maxB)));
  return foot - half - thick;
}

function paintColumn(
  pix: Pix,
  x: number,
  t: number,
  b: number,
  mid: number,
  foot: number,
  wall: number,
  reach: number,
  seed: number,
): void {
  const half = Math.max(1, Math.round(b * reach));
  const top = mid - half;
  const lip = mid + half;
  const side = 0.45 + 0.55 * Math.min(1, b);
  const thick = Math.max(2, Math.round(wall * side));
  const outer = Math.min(foot, lip + thick);
  if (b < 0.06) {
    stem(pix, x, mid, outer);
    return;
  }
  const jag = hash(x, seed) % 7 === 0 ? 1 : 0;
  for (let y = top + jag; y <= outer; y += 1) {
    pix.px(x, y, columnTone(x, y, t, top, lip, outer));
  }
}

function stem(pix: Pix, x: number, mid: number, outer: number): void {
  for (let y = mid - 1; y <= outer; y += 1) {
    const tip = y === mid - 1 || y === outer;
    pix.px(x, y, tip ? palette.woodDark : palette.wood);
  }
}

function columnTone(
  x: number,
  y: number,
  t: number,
  top: number,
  lip: number,
  outer: number,
): number {
  if (y <= top + 1 || y === lip) {
    return palette.woodDark;
  }
  if (y === lip - 1 || y === lip + 1) {
    return palette.woodLite;
  }
  if (y > lip) {
    if (y === outer || x % 9 === 0) {
      return palette.woodDark;
    }
    return palette.wood;
  }
  if (t > 0.46 && t < 0.54) {
    if (y <= top + 2) {
      return palette.dirtLite;
    }
    if (y >= lip - 1) {
      return palette.woodDark;
    }
    return palette.wood;
  }
  if (rib(t)) {
    return palette.wood;
  }
  if (y <= top + 2) {
    return palette.wood;
  }
  const band = Math.floor((y - top) / 3);
  const tones = [palette.dirtLite, palette.brass, palette.dirtLite];
  return tones[Math.abs(band) % tones.length] ?? palette.brass;
}

function rib(t: number): boolean {
  return Math.abs(t - 0.28) < 0.01 || Math.abs(t - 0.74) < 0.01;
}

/** Плоский транец. Чуть выше дальнего борта. */
function transom(
  pix: Pix,
  x0: number,
  mid: number,
  foot: number,
  wall: number,
  reach: number,
  seed: number,
): void {
  const b = beam(0.02);
  const half = Math.max(1, Math.round(b * reach));
  const top = mid - half - 1;
  const lip = mid + half;
  const thick = Math.max(2, Math.round(wall * (0.45 + 0.55 * b)));
  const outer = Math.min(foot, lip + thick);
  for (let x = x0; x <= x0 + 2; x += 1) {
    for (let y = top; y <= outer; y += 1) {
      const edge = x === x0 || y === top || y === outer;
      pix.px(x, y, edge ? palette.woodDark : palette.wood);
    }
  }
  if (hash(seed, 2) % 2 === 0) {
    pix.px(x0 + 1, top + 2, palette.woodLite);
  }
}

function punch(
  pix: Pix,
  tx: number,
  ty: number,
  rw: number,
  rh: number,
  seed: number,
  salt: number,
): void {
  const cx = Math.round(pix.w * (tx + ((hash(seed, salt) % 5) - 2) / 80));
  const cy = Math.round(pix.h * ty);
  const rx = Math.max(2, Math.round(pix.w * rw));
  const ry = Math.max(2, Math.round(pix.h * rh));
  for (let y = cy - ry; y <= cy + ry; y += 1) {
    for (let x = cx - rx; x <= cx + rx; x += 1) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny > 1) {
        continue;
      }
      if (floorTones.has(at(pix, x, y) ?? -1)) {
        pix.erase(x, y);
      }
    }
  }
}

/** Дыра в ближнем борте: песок виден сквозь обшивку. */
function breach(pix: Pix, seed: number): void {
  const x0 = Math.round(pix.w * (0.28 + (hash(seed, 4) % 12) / 100));
  const len = Math.max(6, Math.round(pix.w * 0.09));
  const y0 = Math.round(pix.h * 0.62);
  for (let x = x0; x < x0 + len; x += 1) {
    for (let y = y0; y < pix.h; y += 1) {
      const color = at(pix, x, y);
      if (
        color === palette.wood ||
        color === palette.woodDark ||
        color === palette.woodLite
      ) {
        pix.erase(x, y);
      }
    }
  }
}

function wreck(pix: Pix, seed: number): void {
  hull(pix, 2, seed);
  const cut = Math.round(pix.w * 0.58);
  for (let y = 0; y < pix.h; y += 1) {
    const jag = hash(y + seed, 6) % 7;
    for (let x = cut + jag; x < pix.w; x += 1) {
      pix.erase(x, y);
    }
  }
  const foot = pix.h - 2;
  board(pix, cut - 4, foot - 6, Math.round(pix.w * 0.22), 4, 0.05, seed);
  board(pix, cut + 6, foot - 12, Math.round(pix.w * 0.16), 3, -0.08, seed + 3);
}

function board(
  pix: Pix,
  x: number,
  y: number,
  len: number,
  thick: number,
  slope: number,
  seed: number,
): void {
  for (let i = 0; i < len; i += 1) {
    const px = x + i;
    const py = y + Math.round(i * slope);
    for (let t = 0; t < thick; t += 1) {
      const edge = t === 0 || t === thick - 1;
      const grain = (i + seed) % 4 === 0 ? palette.brass : palette.dirtLite;
      pix.px(px, py + t, edge ? palette.woodDark : grain);
    }
  }
}

function at(pix: Pix, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x >= pix.w || y >= pix.h) {
    return null;
  }
  const i = (y * pix.w + x) * 4;
  if (pix.data[i + 3] === 0) {
    return null;
  }
  return (pix.data[i]! << 16) | (pix.data[i + 1]! << 8) | pix.data[i + 2]!;
}

function normTurn(turn: number): number {
  const d = turn % 360;
  return d < 0 ? d + 360 : d;
}

/** По часовой вокруг середины. 0 оставляет кадр как есть. */
function spin(src: Pix, turn: number): Pix {
  const deg = normTurn(turn);
  if (deg < 0.001 || deg > 359.999) {
    return sit(src);
  }
  const frame = boatFrame(src.w, src.h, deg);
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const cx = (src.w - 1) / 2;
  const cy = (src.h - 1) / 2;
  const ox = (frame.w - 1) / 2;
  const oy = (frame.h - 1) / 2;
  const spun = new Pix(frame.w, frame.h);
  for (let y = 0; y < frame.h; y += 1) {
    for (let x = 0; x < frame.w; x += 1) {
      const dx = x - ox;
      const dy = y - oy;
      const sx = Math.round(cx + dx * c + dy * s);
      const sy = Math.round(cy - dx * s + dy * c);
      const color = at(src, sx, sy);
      if (color !== null) {
        spun.px(x, y, color);
      }
    }
  }
  return sit(spun);
}

/** Самая нижняя точка на подошве, корпус по середине ширины. */
function sit(src: Pix): Pix {
  let minX = src.w;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < src.h; y += 1) {
    for (let x = 0; x < src.w; x += 1) {
      if (at(src, x, y) === null) {
        continue;
      }
      if (x < minX) {
        minX = x;
      }
      if (x > maxX) {
        maxX = x;
      }
      if (y > maxY) {
        maxY = y;
      }
    }
  }
  if (maxX < minX) {
    return src;
  }
  const boxW = maxX - minX + 1;
  const shiftX = Math.round((src.w - boxW) / 2) - minX;
  const shiftY = src.h - 1 - maxY;
  if (shiftX === 0 && shiftY === 0) {
    return src;
  }
  const out = new Pix(src.w, src.h);
  for (let y = 0; y < src.h; y += 1) {
    for (let x = 0; x < src.w; x += 1) {
      const color = at(src, x, y);
      if (color === null) {
        continue;
      }
      out.px(x + shiftX, y + shiftY, color);
    }
  }
  return out;
}

function mirror(src: Pix): Pix {
  const out = new Pix(src.w, src.h);
  for (let y = 0; y < src.h; y += 1) {
    for (let x = 0; x < src.w; x += 1) {
      const color = at(src, x, y);
      if (color === null) {
        continue;
      }
      out.px(src.w - 1 - x, y, color);
    }
  }
  return out;
}
