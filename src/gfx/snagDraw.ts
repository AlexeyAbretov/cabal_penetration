import { palette } from '../palette';
import { hash, lerpColor, Pix } from './pix';

type Seg = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  bx: number;
  by: number;
  thick: number;
  trunk: boolean;
};

/**
 * Коряга для водоёма. Стадия 0 — стволы, ветки и листва.
 * 1 — часть листьев сбита, на воде уже лежат листья.
 * 2 — голая древесина. 3 — только листья на воде.
 * Число стволов и веток берётся из seed и не прыгает между кадрами.
 * Листва ложится на древесину и закрывает её не целиком.
 * У воды ствол сужается и темнеет, кромка не режет воду прямой линией.
 */
export function paintSnag(
  w: number,
  h: number,
  stage: number,
  flash: boolean,
  seed: number,
): Pix {
  const pix = new Pix(w, h);
  const wood = flash ? palette.ink : palette.wood;
  const lite = flash ? palette.ink : palette.woodLite;
  const dark = flash ? palette.ink : palette.woodDark;
  const segs = layout(w, h, seed);
  if (stage < 3) {
    for (const seg of segs) {
      limb(pix, seg, h, wood, lite, dark, 1);
    }
    if (stage < 2) {
      foliage(pix, segs, w, h, stage, flash, seed);
    }
    const spine = segs[0];
    if (spine) {
      limb(pix, spine, h, wood, lite, dark, 0.34);
    }
    meetWater(pix, seed, flash);
  }
  if (stage >= 1) {
    floaters(pix, w, h, flash, seed);
  }
  return pix;
}

/**
 * Один толстый ствол из воды, иногда короткий обломок рядом,
 * и несколько веток разной толщины. Концы веток остаются голыми.
 */
function layout(w: number, h: number, seed: number): Seg[] {
  const segs: Seg[] = [];
  const px = Math.max(1, Math.round(h / 30));
  const x0 = w * (0.34 + (hash(seed, 1) % 32) / 100);
  const dir = hash(seed, 9) % 2 === 0 ? -1 : 1;
  const lean = dir * (0.14 + (hash(seed, 2) % 20) / 100);
  const x1 = clamp(x0 + lean * w, w * 0.14, w * 0.86);
  const y1 = h * (0.06 + (hash(seed, 3) % 10) / 100);
  const trunk = bend(
    x0,
    h - 1,
    x1,
    y1,
    px * (3 + (hash(seed, 4) % 2)),
    true,
    seed,
    0,
  );
  segs.push(trunk);
  if (hash(seed, 5) % 3 !== 0) {
    const side = hash(seed, 6) % 2 === 0 ? -1 : 1;
    const bx = clamp(x0 + side * w * 0.2, w * 0.08, w * 0.92);
    const top = h * (0.64 + (hash(seed, 7) % 16) / 100);
    segs.push(
      bend(
        bx,
        h - 1,
        clamp(bx + side * w * 0.06, 2, w - 3),
        top,
        Math.max(2, px + 1),
        true,
        seed,
        1,
      ),
    );
  }
  const forks = 3 + (hash(seed, 8) % 4);
  for (let f = 0; f < forks; f += 1) {
    const t = 0.3 + (hash(seed, 20 + f) % 48) / 100;
    const from = at(trunk, t);
    const side = hash(seed, 40 + f) % 2 === 0 ? -1 : 1;
    const reach = w * (0.18 + (hash(seed, 60 + f) % 24) / 100);
    const slot = hash(seed, 80 + f) % 5;
    const tilt = [-0.28, -0.1, 0.08, 0.22, 0.4][slot] ?? 0.1;
    const rise = tilt + ((hash(seed, 81 + f) % 7) - 3) / 100;
    const thick = 1 + (hash(seed, 100 + f) % 3);
    segs.push(
      bend(
        from.x,
        from.y,
        clamp(from.x + side * reach, 2, w - 3),
        clamp(from.y - rise * h, 2, h - 3),
        thick,
        false,
        seed,
        20 + f,
      ),
    );
  }
  return segs;
}

function bend(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thick: number,
  trunk: boolean,
  seed: number,
  n: number,
): Seg {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const bow = ((hash(seed, 200 + n) % 5) - 2) * Math.max(1, thick * 0.25);
  return {
    x0,
    y0,
    x1,
    y1,
    bx: (-dy / len) * bow,
    by: (dx / len) * bow,
    thick,
    trunk,
  };
}

function at(seg: Seg, t: number): { x: number; y: number } {
  const u = 1 - t;
  const mx = (seg.x0 + seg.x1) / 2 + seg.bx;
  const my = (seg.y0 + seg.y1) / 2 + seg.by;
  return {
    x: u * u * seg.x0 + 2 * u * t * mx + t * t * seg.x1,
    y: u * u * seg.y0 + 2 * u * t * my + t * t * seg.y1,
  };
}

function limb(
  pix: Pix,
  seg: Seg,
  h: number,
  wood: number,
  lite: number,
  dark: number,
  scale: number,
): void {
  const thick = Math.max(1, seg.thick * scale);
  const span = Math.hypot(seg.x1 - seg.x0, seg.y1 - seg.y0);
  const steps = Math.max(1, Math.round(span));
  const taper = seg.trunk ? 0.78 : 0.5;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const p = at(seg, t);
    const r = dipped(p.y, h, Math.max(0.8, thick * (1 - t * taper)));
    dab(pix, p.x, p.y, r, wood, lite, dark);
  }
}

/** Ближе к подошве ствол тоньше: в воду он входит, а не стоит срезом. */
function dipped(y: number, h: number, r: number): number {
  const band = Math.max(4, h * 0.22);
  const above = h - 1 - y;
  if (above >= band) {
    return r;
  }
  const k = Math.max(0, above) / band;
  return Math.max(0.5, r * (0.35 + 0.65 * k));
}

/**
 * Кромка у воды волнистая и темнее. Столбец обрывается
 * на своей строке, ствол посредине не дырявится.
 */
function meetWater(pix: Pix, seed: number, flash: boolean): void {
  const band = Math.max(4, Math.round(pix.h * 0.2));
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
      pix.px(x, y, lerpColor(color, palette.line, depth * 0.55));
    }
  }
}

function dab(
  pix: Pix,
  x: number,
  y: number,
  r: number,
  wood: number,
  lite: number,
  dark: number,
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
      let color = wood;
      if (dy < 0 && dx <= 0) {
        color = lite;
      } else if (dy > 0) {
        color = dark;
      }
      pix.px(cx + dx, cy + dy, color);
    }
  }
}

function foliage(
  pix: Pix,
  segs: readonly Seg[],
  w: number,
  h: number,
  stage: number,
  flash: boolean,
  seed: number,
): void {
  const leaf = flash ? palette.ink : palette.leaf;
  const lite = flash ? palette.ink : palette.leafLite;
  const dark = flash ? palette.ink : palette.leafDark;
  let n = 0;
  for (let i = 0; i < segs.length; i += 1) {
    const seg = segs[i]!;
    if (seg.trunk && i > 0) {
      continue;
    }
    const spots = i === 0 ? 2 : 1;
    for (let s = 0; s < spots; s += 1) {
      n += 1;
      if (stage === 1 && hash(seed, 300 + n) % 2 === 0) {
        continue;
      }
      if (i > 0 && hash(seed, 400 + n) % 3 === 0) {
        continue;
      }
      const t = i === 0 ? 0.42 + s * 0.2 : 0.48;
      const p = at(seg, t);
      const dx = seg.x1 - seg.x0;
      const dy = seg.y1 - seg.y0;
      const len = Math.hypot(dx, dy) || 1;
      const side = hash(seed, 500 + n) % 2 === 0 ? -1 : 1;
      const shove = seg.thick * 0.22;
      const rx = clumpRadius(w, 0.055, hash(seed, 600 + n) % 5);
      const ry = clumpRadius(h, 0.08, hash(seed, 700 + n) % 4);
      clump(
        pix,
        p.x + (-dy / len) * shove * side,
        p.y + (dx / len) * shove * side,
        rx,
        ry,
        leaf,
        lite,
        dark,
      );
    }
  }
}

function clumpRadius(span: number, base: number, extra: number): number {
  return Math.max(3, Math.round(span * (base + extra / 100)));
}

function clump(
  pix: Pix,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  leaf: number,
  lite: number,
  dark: number,
): void {
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const e = (dx * dx) / rx2 + (dy * dy) / ry2;
      if (e > 1 || hash(x, y) % 5 === 0) {
        continue;
      }
      let color = leaf;
      if (dx < -rx * 0.15 && dy < 0 && hash(x, y) % 3 !== 0) {
        color = lite;
      } else if (e > 0.72 || dy > ry * 0.35) {
        color = hash(x, y) % 2 === 0 ? dark : leaf;
      }
      pix.px(x, y, color);
    }
  }
}

function floaters(
  pix: Pix,
  w: number,
  h: number,
  flash: boolean,
  seed: number,
): void {
  const leaf = flash ? palette.ink : palette.leaf;
  const lite = flash ? palette.ink : palette.leafLite;
  const dark = flash ? palette.ink : palette.leafDark;
  const count = 6 + (hash(seed, 9) % 5);
  const band = Math.max(2, Math.round(h * 0.14));
  for (let i = 0; i < count; i += 1) {
    const x = 1 + (hash(seed, 800 + i) % Math.max(1, w - 4));
    const y = h - 1 - (hash(seed, 900 + i) % band);
    bit(pix, x, y, hash(seed, 950 + i) % 3, leaf, lite, dark);
  }
}

function bit(
  pix: Pix,
  x: number,
  y: number,
  kind: number,
  leaf: number,
  lite: number,
  dark: number,
): void {
  if (kind === 0) {
    pix.px(x, y, leaf);
    pix.px(x + 1, y, dark);
    pix.px(x, y - 1, lite);
    return;
  }
  if (kind === 1) {
    pix.px(x, y, dark);
    pix.px(x + 1, y - 1, leaf);
    pix.px(x + 2, y - 2, lite);
    return;
  }
  pix.px(x, y, leaf);
  pix.px(x + 1, y, leaf);
  pix.px(x + 1, y - 1, lite);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
