import { palette } from '../palette';
import { hash, Pix } from './pix';

type Mode = 'full' | 'torn' | 'bare';

type Pt = {
  x: number;
  y: number;
  t: number;
  nx: number;
  ny: number;
};

/**
 * Папоротник. Стадия 0 — розетка перистых вай и улитки в середине.
 * 1 — часть перьев сорвана, у подошвы уже лежат вайи.
 * 2 — голые стержни. 3 — только перья на земле.
 * Число вай и наклон берутся из seed и не прыгают между стадиями.
 * Самая длинная колонка касается нижней строки. Края короче,
 * между ними виден грунт. Кончики вай ниже подошвы обрезаются.
 * Удар цвет не меняет.
 */
export function paintFern(
  w: number,
  h: number,
  stage: number,
  seed: number,
): Pix {
  const pix = new Pix(w, h);
  if (stage < 3) {
    clump(pix, w, h, stage, seed);
  }
  if (stage >= 1) {
    litter(pix, w, h, seed);
  }
  return pix;
}

function clump(
  pix: Pix,
  w: number,
  h: number,
  stage: number,
  seed: number,
): void {
  const n = 7 + (hash(seed, 1) % 3);
  const tilt = ((hash(seed, 2) % 9) - 4) * 0.035;
  const lean = hash(seed, 3) % 2 === 0 ? -1 : 1;
  const cx = w * (0.5 + lean * 0.03);
  // 6 рядов каудекса и добор: низ длинной колонки на последней строке.
  const cy = Math.max(1, h - 6);
  const order: number[] = [];
  for (let i = 0; i < n; i += 1) {
    order.push(i);
  }
  order.sort((a, b) => Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2));
  for (const i of order) {
    const u = n <= 1 ? 0.5 : i / (n - 1);
    const edge = Math.abs(u - 0.5) * 2;
    const ang = -1.2 + u * 2.4 + tilt;
    const len =
      h *
      (0.54 +
        (1 - edge) * 0.18 +
        lean * (u - 0.5) * 0.16 +
        (hash(seed, 10 + i) % 6) / 80);
    let mode: Mode = 'full';
    if (stage >= 2 || (stage === 1 && edge > 0.72)) {
      mode = 'bare';
    } else if (stage === 1) {
      mode = 'torn';
    }
    stand(pix, cx, cy, ang, len, mode);
  }
  caudex(pix, cx, cy, seed);
  if (stage === 0) {
    fiddle(pix, cx - 4, h * 0.3, seed);
    fiddle(pix, cx + 5, h * 0.36, seed + 1);
  }
}

/** Вайя дугой: середина выше кончика, боковые кончики клонятся вниз. */
function stand(
  pix: Pix,
  cx: number,
  cy: number,
  ang: number,
  len: number,
  mode: Mode,
): void {
  const spread = Math.sin(ang);
  const rise = Math.cos(ang);
  const x1 = cx + spread * len;
  const y1 = cy - rise * len * 0.58 + Math.abs(spread) * len * 0.36;
  const mx = cx + spread * len * 0.55;
  const my = cy - len * (0.42 + rise * 0.4);
  frond(pix, cx, cy, mx, my, x1, y1, mode, 0.2);
}

function frond(
  pix: Pix,
  x0: number,
  y0: number,
  mx: number,
  my: number,
  x1: number,
  y1: number,
  mode: Mode,
  feather: number,
): void {
  const pts = curve(x0, y0, mx, my, x1, y1);
  if (mode !== 'bare') {
    const cut = mode === 'torn' ? 0.5 : 1;
    for (const pt of pts) {
      if (pt.t < 0.08 || pt.t > 0.94 || pt.t > cut) {
        continue;
      }
      if (Math.round(pt.t * pts.length) % 2 !== 0) {
        continue;
      }
      const span = Math.hypot(x1 - x0, y1 - y0);
      const reach =
        Math.sin(pt.t * Math.PI) *
        span *
        feather *
        (0.78 + (hash(Math.round(pt.x), Math.round(pt.y)) % 4) * 0.08);
      if (reach < 2) {
        continue;
      }
      pinna(pix, pt.x, pt.y, pt.nx, pt.ny, reach);
      pinna(pix, pt.x, pt.y, -pt.nx, -pt.ny, reach * 0.92);
    }
  }
  for (const pt of pts) {
    const x = Math.round(pt.x);
    const y = Math.round(pt.y);
    if (mode === 'full' && pt.t > 0.78) {
      pix.px(x, y, pt.t > 0.9 ? palette.leafLite : palette.leaf);
      continue;
    }
    pix.px(x, y, pt.t > 0.7 ? palette.woodLite : palette.wood);
    if (pt.t < 0.45) {
      pix.px(x + 1, y, palette.woodDark);
    }
  }
}

function curve(
  x0: number,
  y0: number,
  mx: number,
  my: number,
  x1: number,
  y1: number,
): Pt[] {
  const steps = Math.max(6, Math.round(Math.hypot(x1 - x0, y1 - y0) * 1.3));
  const pts: Pt[] = [];
  let px = x0;
  let py = y0;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * x0 + 2 * u * t * mx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * my + t * t * y1;
    const tx = x - px;
    const ty = y - py;
    const mag = Math.hypot(tx, ty) || 1;
    pts.push({ x, y, t, nx: -ty / mag, ny: tx / mag });
    px = x;
    py = y;
  }
  return pts;
}

/** Перо поперёк стержня: тёмное у оси, светлый кончик, тень снизу. */
function pinna(
  pix: Pix,
  x: number,
  y: number,
  nx: number,
  ny: number,
  len: number,
): void {
  const n = Math.max(2, Math.round(len));
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    const px = Math.round(x + nx * i);
    const py = Math.round(y + ny * i);
    let color: number = palette.leaf;
    if (t > 0.72) {
      color = palette.leafLite;
    } else if (t < 0.3) {
      color = palette.leafDark;
    }
    pix.px(px, py, color);
    if (t > 0.3 && t < 0.7) {
      pix.px(px, py + 1, palette.leafDark);
    }
  }
}

/** Колонки короче к краям. Общей подошвы нет, грунт заходит в промежутки. */
function caudex(pix: Pix, cx: number, cy: number, seed: number): void {
  const x = Math.round(cx) - 2;
  const top = Math.round(cy) - 1;
  const down = [2, 4, 6, 5, 3];
  for (let i = 0; i < down.length; i += 1) {
    const rows = (down[i] ?? 3) + (hash(seed, 40 + i) % 2);
    for (let k = 0; k < rows; k += 1) {
      const tip = k + 1 === rows;
      const shade = tip || (i === 0 && k > 0);
      pix.px(x + i, top + k, shade ? palette.barkDark : palette.bushStump);
    }
  }
  if (hash(seed, 47) % 3 !== 0) {
    pix.px(x - 1, top + 4, palette.barkDark);
  }
  if (hash(seed, 48) % 3 !== 0) {
    pix.px(x + 5, top + 3, palette.barkDark);
  }
}

/** Молодой лист улиткой. На раненой стадии их уже нет. */
function fiddle(pix: Pix, x: number, y: number, salt: number): void {
  const cx = Math.round(x);
  const cy = Math.round(y + (hash(salt, 1) % 3) - 1);
  const pts: [number, number, number][] = [
    [0, 0, palette.leaf],
    [1, 0, palette.leaf],
    [1, -1, palette.leafLite],
    [0, -1, palette.leafLite],
    [-1, -1, palette.leaf],
    [-1, 0, palette.leafDark],
    [-1, 1, palette.leaf],
    [0, 2, palette.leafDark],
  ];
  for (const [dx, dy, color] of pts) {
    pix.px(cx + dx, cy + dy, color);
  }
}

/**
 * Срезанные вайи у подошвы. Те же доли кадра на каждой стадии,
 * низ не прыгает, когда розетка исчезает.
 */
function litter(pix: Pix, w: number, h: number, seed: number): void {
  const shift = ((hash(seed, 20) % 7) - 3) / 100;
  const bits: [number, number, number, number][] = [
    [0.14, 0.02, -0.4, 0.22],
    [0.32, 0.06, 0.25, 0.16],
    [0.48, 0.1, -0.1, 0.2],
    [0.66, 0.05, 0.5, 0.18],
    [0.84, 0.02, -0.65, 0.14],
  ];
  for (const [fx, lift, ang, len] of bits) {
    const x = w * (fx + shift);
    const y = h - 1 - h * lift;
    const reach = w * len;
    const x1 = x + Math.cos(ang) * reach;
    const y1 = y + Math.sin(ang) * reach * 0.28;
    const mx = (x + x1) / 2;
    const my = Math.min(y, y1) - h * 0.04;
    frond(pix, x, y, mx, my, x1, y1, 'full', 0.34);
  }
  const spots: [number, number][] = [
    [0.06, 0.01],
    [0.22, 0.04],
    [0.4, 0.08],
    [0.58, 0.07],
    [0.74, 0.03],
    [0.92, 0.01],
  ];
  for (let i = 0; i < spots.length; i += 1) {
    const spot = spots[i];
    if (!spot) {
      continue;
    }
    const [fx, lift] = spot;
    scrap(
      pix,
      Math.round((fx + shift) * (w - 1)),
      Math.round(h - 1 - lift * h),
      hash(seed, 30 + i) % 2 === 0 ? 1 : -1,
    );
  }
}

function scrap(pix: Pix, x: number, y: number, dir: number): void {
  pix.px(x, y, palette.leaf);
  pix.px(x + dir, y, palette.leaf);
  pix.px(x + dir * 2, y, palette.leafLite);
  pix.px(x + dir, y - 1, palette.leafLite);
  pix.px(x, y + 1, palette.leafDark);
}
