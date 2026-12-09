import { palette } from '../palette';
import type { PalmLean } from '../types';
import { hash, Pix } from './pix';

type Tone = {
  leaf: number;
  lite: number;
  dark: number;
  ridge: number;
};

type Bark = {
  wood: number;
  lite: number;
  dark: number;
};

/**
 * Пальма. Стадия 0 — веер вай и кольчатый ствол.
 * 1 — часть вай сорвана, у подошвы уже лежат листья.
 * 2 — ствол сломан, крона лежит рядом.
 * 3 — пень и та же крона на земле.
 * lean гнёт ствол дугой в эту сторону. Нет — ствол прямой.
 * bow — сила дуги. 1 — прежний наклон, больше 1 сильнее.
 * Кадр шире метки, если крона иначе не влезает.
 * Подошва остаётся в середине кадра. Крона падает в сторону дуги,
 * без дуги сторона берётся из seed и не прыгает.
 * Удар цвет не меняет.
 */
export function paintPalm(
  w: number,
  h: number,
  stage: number,
  seed: number,
  lean?: PalmLean,
  bow = 1,
): Pix {
  const leaf = tones();
  const bark = woods();
  const bend = bendOf(lean);
  const amp = arcAmp(h, bend, bow);
  const frameW = palmWidth(w, h, amp);
  const pix = new Pix(frameW, h);
  const dir = fallDir(seed, bend);
  if (stage >= 2) {
    layCrown(pix, frameW, h, dir, leaf);
  } else if (stage >= 1) {
    shed(pix, frameW, h, leaf);
  }
  const top = stage >= 3 ? 0.9 : stage >= 2 ? 0.7 : 0.4;
  trunk(pix, frameW, h, top, stage >= 2, bark, bend, amp);
  if (stage < 2) {
    crown(pix, h, stage, leaf, axisAt(h * top, h, frameW, bend, amp));
  }
  return pix;
}

type Bend = -1 | 0 | 1;

function bendOf(lean: PalmLean | undefined): Bend {
  if (lean === 'left') {
    return -1;
  }
  if (lean === 'right') {
    return 1;
  }
  return 0;
}

function fallDir(seed: number, bend: Bend): 1 | -1 {
  if (bend < 0) {
    return -1;
  }
  if (bend > 0) {
    return 1;
  }
  return hash(seed, 4) % 2 === 0 ? 1 : -1;
}

/** Половина кроны с кончиками вай. Дуга не должна вылезти за кадр. */
function crownReach(h: number): number {
  return h * 0.31 * 1.22;
}

/**
 * Сдвиг оси на верхнем краю кадра при bow = 1.
 * У подошвы дуга ещё прямая, на срезе ствола сдвиг меньше.
 * bow больше 1 умножает этот сдвиг, кадр при этом растёт.
 */
function arcAmp(h: number, bend: Bend, bow: number): number {
  if (bend === 0 || bow <= 0) {
    return 0;
  }
  return h * 0.42 * bow;
}

/** Ширина, в которой крона на дуге ещё целиком. Уже метки не сжимает. */
function palmWidth(w: number, h: number, amp: number): number {
  const shift = Math.abs(amp) * 0.36;
  const need = Math.ceil((crownReach(h) + shift + 6) * 2);
  return Math.max(w, need);
}

/** x оси. От подошвы к верху сдвиг растёт квадратом — это дуга. */
function axisAt(
  y: number,
  h: number,
  w: number,
  bend: Bend,
  amp: number,
): number {
  const u = 1 - y / Math.max(1, h - 1);
  return w * 0.5 + bend * amp * u * u;
}

function tones(): Tone {
  return {
    leaf: palette.leaf,
    lite: palette.leafLite,
    dark: palette.leafDark,
    ridge: palette.grassLite,
  };
}

function woods(): Bark {
  return {
    wood: palette.wood,
    lite: palette.woodLite,
    dark: palette.barkDark,
  };
}

/** Кольца темнее тела. Слом наверху рваный, низ у подошвы толще. */
function trunk(
  pix: Pix,
  w: number,
  h: number,
  topFrac: number,
  broken: boolean,
  bark: Bark,
  bend: Bend,
  amp: number,
): void {
  const top = Math.round(h * topFrac);
  const base = h - 1;
  const span = Math.max(1, base - top);
  for (let y = top; y <= base; y += 1) {
    const t = (y - top) / span;
    const cx = axisAt(y, h, w, bend, amp);
    let half = h * (0.031 + 0.02 * t);
    if (broken && y < top + 5) {
      half = Math.max(1.2, half + ((hash(y, 9) % 5) - 2) * 0.45);
    }
    const left = cx - half;
    const right = cx + half;
    const ring = y % 4 === 0;
    const x0 = Math.floor(left);
    const x1 = Math.ceil(right);
    for (let x = x0; x <= x1; x += 1) {
      const u = (x - left) / Math.max(1, right - left);
      let color = bark.wood;
      if (u < 0.3) {
        color = bark.lite;
      } else if (u > 0.7) {
        color = bark.dark;
      }
      if (ring && u > 0.12 && u < 0.92) {
        color = bark.dark;
      } else if (hash(x, y) % 8 === 0) {
        color = bark.dark;
      }
      pix.px(x, y, color);
    }
  }
}

/**
 * Плотная крона: вайи чуть длиннее пятна, пятно закрывает середину.
 * Снаружи остаётся зубчатый край. Сорванные на стадии 1 не рисуются.
 */
function crown(
  pix: Pix,
  h: number,
  stage: number,
  tone: Tone,
  hx: number,
): void {
  const hy = h * 0.31;
  const rx = h * 0.31;
  const ry = h * 0.17;
  const n = 42;
  for (let i = 0; i < n; i += 1) {
    if (stage > 0 && i % 3 === 2) {
      continue;
    }
    const u = i / (n - 1);
    const ang = -2.55 + u * 5.1;
    const wobble = ((hash(i, 2) % 9) - 4) * 0.045;
    fan(pix, hx, hy, ang, rx, ry, 1.08 + wobble, tone, 4.6);
  }
  mass(pix, hx, hy, rx, ry, stage > 0 ? 0.7 : 1, tone);
  skirt(pix, hx, hy, rx, ry, stage, tone);
}

function mass(
  pix: Pix,
  hx: number,
  hy: number,
  rx: number,
  ry: number,
  scale: number,
  tone: Tone,
): void {
  const sx = rx * scale;
  const sy = ry * scale;
  const y0 = Math.floor(hy - sy);
  const y1 = Math.ceil(hy + sy);
  const x0 = Math.floor(hx - sx);
  const x1 = Math.ceil(hx + sx);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = (x + 0.5 - hx) / sx;
      const dy = (y + 0.5 - hy) / sy;
      const ang = Math.atan2(dx, -dy);
      const lump = 0.76 + 0.24 * Math.abs(Math.sin(ang * 3.2));
      if (dx * dx + dy * dy > lump * lump) {
        continue;
      }
      if (dx * dx + dy * dy > 0.72 && hash(x, y) % 5 === 0) {
        continue;
      }
      pix.px(x, y, leafTone(tone, dx, dy, dx * dx + dy * dy));
    }
  }
}

/** Вайя до края эллипса и чуть дальше. Кончик загибается вниз. */
function fan(
  pix: Pix,
  hx: number,
  hy: number,
  ang: number,
  rx: number,
  ry: number,
  past: number,
  tone: Tone,
  thick: number,
): void {
  const dx = Math.sin(ang);
  const dy = -Math.cos(ang);
  const denom = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  const edge = denom > 0 ? 1 / Math.sqrt(denom) : rx;
  const reach = edge * past;
  const x1 = hx + dx * reach;
  const y1 = hy + dy * reach + Math.abs(dx) * ry * 0.22;
  blade(pix, hx, hy, x1, y1, -dy * reach * 0.06, ry * 0.12, thick, tone);
}

/** Короткие вайи под кроной, по бокам ствола. */
function skirt(
  pix: Pix,
  hx: number,
  hy: number,
  rx: number,
  ry: number,
  stage: number,
  tone: Tone,
): void {
  const slots = [0.12, 0.28, 0.72, 0.88];
  for (let i = 0; i < slots.length; i += 1) {
    if (stage > 0 && i % 2 === 0) {
      continue;
    }
    const u = slots[i] ?? 0.5;
    const x0 = hx + (u - 0.5) * rx * 0.85;
    const y0 = hy + ry * 0.25;
    const x1 = hx + (u - 0.5) * rx * 1.2;
    const y1 = hy + ry * 0.62;
    blade(pix, x0, y0, x1, y1, 0, ry * 0.12, 3.2, tone);
  }
}

function blade(
  pix: Pix,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  bowX: number,
  bowY: number,
  thick: number,
  tone: Tone,
): void {
  const span = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.round(span));
  const mx = (x0 + x1) / 2 + bowX;
  const my = (y0 + y1) / 2 + bowY;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * x0 + 2 * u * t * mx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * my + t * t * y1;
    const point = t > 0.84 ? (1 - t) / 0.16 : 1;
    const r = Math.max(0.8, thick * (0.55 + 0.45 * point));
    dab(pix, x, y, r, tone, t);
  }
}

function dab(
  pix: Pix,
  x: number,
  y: number,
  r: number,
  tone: Tone,
  tip: number,
): void {
  const rad = Math.ceil(r);
  const r2 = r * r;
  const cx = Math.round(x);
  const cy = Math.round(y);
  for (let dy = -rad; dy <= rad; dy += 1) {
    for (let dx = -rad; dx <= rad; dx += 1) {
      if (dx * dx + dy * dy > r2) {
        continue;
      }
      let color = tone.leaf;
      if (dy < -r * 0.35 && dx <= 0 && tip > 0.86) {
        color = tone.ridge;
      } else if (dy < -r * 0.2) {
        color = tone.lite;
      } else if (dy > r * 0.45) {
        color = tone.dark;
      }
      pix.px(cx + dx, cy + dy, color);
    }
  }
}

function leafTone(tone: Tone, dx: number, dy: number, e: number): number {
  const n = hash(Math.round(dx * 48), Math.round(dy * 48));
  if (dx < 0 && dy < 0.1 && n % 4 === 0) {
    return tone.lite;
  }
  if ((e > 0.62 || dy > 0.4) && n % 2 === 0) {
    return tone.dark;
  }
  if (n % 9 === 0) {
    return tone.dark;
  }
  return tone.leaf;
}

/** Несколько вай у подошвы после первого попадания. */
function shed(pix: Pix, w: number, h: number, tone: Tone): void {
  const y = h - 2;
  const mid = w * 0.5;
  const bits: [number, number, number][] = [
    [-0.22, -0.9, 0.16],
    [-0.1, -0.4, 0.12],
    [0.12, 0.35, 0.13],
    [0.24, 1.1, 0.15],
  ];
  for (const [fx, ang, len] of bits) {
    const x = mid + fx * h;
    const tip = y - h * 0.045;
    blade(pix, x, y, x + Math.sin(ang) * h * len, tip, 0, 2, 2.4, tone);
  }
}

/** Сорванная крона лежит в сторону dir, пень остаётся по центру. */
function layCrown(
  pix: Pix,
  w: number,
  h: number,
  dir: 1 | -1,
  tone: Tone,
): void {
  const hx = w * 0.5 + dir * Math.min(h * 0.2, w * 0.22);
  const hy = h - 1 - h * 0.05;
  const rx = h * 0.16;
  const ry = h * 0.055;
  const n = 16;
  for (let i = 0; i < n; i += 1) {
    const u = i / (n - 1);
    const ang = -2.4 + u * 4.8;
    fan(pix, hx, hy, ang, rx, ry, 1.35, tone, 3.2);
  }
  mass(pix, hx, hy, rx, ry, 1, tone);
}
