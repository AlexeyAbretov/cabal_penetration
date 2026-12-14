import { palette } from '../palette';
import type { FacetVariant } from '../types';
import { hash, inkOutline, Pix } from './pix';

type Kind = 'body' | 'left' | 'right';

type Norm = readonly (readonly [number, number])[];

type Chunk = {
  readonly pts: Norm;
  readonly kind: Kind;
};

type Facet = {
  readonly body: Norm;
  readonly left: Norm;
  readonly right: Norm;
  readonly leftSeam: Norm;
  readonly rightSeam: Norm;
  readonly crack: Norm;
  readonly crackLeft: Norm;
  readonly crackRight: Norm;
  readonly chip: Norm;
  readonly gouge: Norm;
  readonly ruin: readonly Chunk[];
  readonly ruinCrack: Norm;
};

type Box = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/**
 * Валун с плоскими гранями. Свет сверху слева, тень справа снизу.
 * ridge — седло, три вершины. slab — плита с плоским верхом.
 * spike — один зуб. lean — гребень поднимается вправо.
 * Силуэт не прыгает между стадиями.
 * 0 — целый, одна трещина. 1 — ещё трещины и скол.
 * 2 — отбит гребень. Низ закрывает газон.
 */
export function paintRock(
  w: number,
  h: number,
  stage: number,
  variant: FacetVariant = 'ridge',
): Pix {
  const pix = new Pix(w, h);
  const facet = facetOf(variant);
  fillStone(pix, poly(w, h, facet.body), 'body');
  fillStone(pix, poly(w, h, facet.left), 'left');
  fillStone(pix, poly(w, h, facet.right), 'right');
  seam(pix, poly(w, h, facet.leftSeam));
  seam(pix, poly(w, h, facet.rightSeam));
  fissure(pix, poly(w, h, facet.crack));
  if (stage >= 1) {
    fissure(pix, poly(w, h, facet.crackLeft));
    bite(pix, poly(w, h, facet.chip));
  }
  if (stage >= 2) {
    fissure(pix, poly(w, h, facet.crackRight));
    bite(pix, poly(w, h, facet.gouge));
  }
  litRim(pix);
  inkOutline(pix, palette.line);
  return pix;
}

/** Плотное тело валуна. Координаты — пиксели кадра. */
export function rockContains(
  w: number,
  h: number,
  x: number,
  y: number,
  variant: FacetVariant = 'ridge',
): boolean {
  return hits(w, h, x, y, standingNorms(facetOf(variant)));
}

/**
 * Плотное тело кучи. Координаты — пиксели кадра кучи.
 * Силуэт тот же, что у стоящего камня.
 */
export function rockRuinContains(
  w: number,
  h: number,
  x: number,
  y: number,
  variant: FacetVariant = 'ridge',
): boolean {
  return hits(w, h, x, y, ruinNorms(facetOf(variant)));
}

/** Рамка силуэта в пикселях кадра. ruin — куча, не стоящий камень. */
export function rockBox(
  w: number,
  h: number,
  ruin: boolean,
  variant: FacetVariant = 'ridge',
): Box {
  const facet = facetOf(variant);
  const norms = ruin ? ruinNorms(facet) : standingNorms(facet);
  let left = w;
  let right = 0;
  let top = h;
  let bottom = 0;
  for (const norm of norms) {
    const box = bounds(poly(w, h, norm));
    left = Math.min(left, box.left);
    right = Math.max(right, box.right);
    top = Math.min(top, box.top);
    bottom = Math.max(bottom, box.bottom);
  }
  return {
    left: Math.max(0, left - 1),
    right: Math.min(Math.max(0, w - 1), right + 1),
    top: Math.max(0, top - 1),
    bottom: Math.min(Math.max(0, h - 1), bottom + 1),
  };
}

/** Низкая куча после слома. Те же грани, уже без гребня. */
export function paintRockRuin(
  w: number,
  h: number,
  variant: FacetVariant = 'ridge',
): Pix {
  const pix = new Pix(w, h);
  const facet = facetOf(variant);
  for (const chunk of facet.ruin) {
    fillStone(pix, poly(w, h, chunk.pts), chunk.kind);
  }
  fissure(pix, poly(w, h, facet.ruinCrack));
  litRim(pix);
  inkOutline(pix, palette.line);
  return pix;
}

/** Седло. Гребень с седловиной, по бокам два камня. */
const RIDGE: Facet = {
  body: [
    [0.1, 0.62],
    [0.06, 0.4],
    [0.16, 0.22],
    [0.3, 0.1],
    [0.42, 0.24],
    [0.52, 0.08],
    [0.66, 0.16],
    [0.8, 0.08],
    [0.92, 0.24],
    [0.97, 0.46],
    [0.9, 0.7],
    [0.74, 0.86],
    [0.48, 0.98],
    [0.22, 0.94],
    [0.1, 0.78],
  ],
  left: [
    [0.02, 0.7],
    [0.08, 0.52],
    [0.2, 0.46],
    [0.32, 0.6],
    [0.26, 0.88],
    [0.06, 0.98],
  ],
  right: [
    [0.66, 0.64],
    [0.78, 0.46],
    [0.96, 0.56],
    [0.98, 0.78],
    [0.82, 0.98],
    [0.64, 0.86],
  ],
  leftSeam: [
    [0.18, 0.5],
    [0.28, 0.66],
    [0.22, 0.9],
  ],
  rightSeam: [
    [0.74, 0.5],
    [0.7, 0.7],
    [0.78, 0.94],
  ],
  crack: [
    [0.44, 0.22],
    [0.4, 0.4],
    [0.46, 0.58],
    [0.4, 0.78],
  ],
  crackLeft: [
    [0.28, 0.16],
    [0.22, 0.34],
    [0.3, 0.5],
  ],
  crackRight: [
    [0.7, 0.18],
    [0.78, 0.36],
    [0.7, 0.52],
  ],
  chip: [
    [0.26, 0.1],
    [0.38, 0.08],
    [0.34, 0.22],
    [0.24, 0.2],
  ],
  gouge: [
    [0.6, 0.08],
    [0.82, 0.06],
    [0.9, 0.22],
    [0.74, 0.34],
    [0.58, 0.22],
  ],
  ruin: [
    {
      pts: [
        [0.04, 0.55],
        [0.14, 0.28],
        [0.3, 0.42],
        [0.24, 0.98],
        [0.04, 0.98],
      ],
      kind: 'left',
    },
    {
      pts: [
        [0.28, 0.62],
        [0.4, 0.18],
        [0.58, 0.3],
        [0.66, 0.58],
        [0.58, 0.98],
        [0.32, 0.98],
      ],
      kind: 'body',
    },
    {
      pts: [
        [0.64, 0.7],
        [0.76, 0.4],
        [0.94, 0.52],
        [0.96, 0.98],
        [0.68, 0.98],
      ],
      kind: 'right',
    },
    {
      pts: [
        [0.7, 0.78],
        [0.82, 0.62],
        [0.9, 0.8],
        [0.78, 0.98],
      ],
      kind: 'left',
    },
  ],
  ruinCrack: [
    [0.46, 0.28],
    [0.42, 0.55],
    [0.5, 0.82],
  ],
};

/** Плита. Широкий плоский верх, бока почти отвесные. */
const SLAB: Facet = {
  body: [
    [0.08, 0.78],
    [0.04, 0.46],
    [0.1, 0.24],
    [0.2, 0.12],
    [0.8, 0.1],
    [0.9, 0.22],
    [0.96, 0.46],
    [0.92, 0.76],
    [0.78, 0.94],
    [0.48, 0.98],
    [0.2, 0.94],
  ],
  left: [
    [0.08, 0.55],
    [0.16, 0.22],
    [0.46, 0.16],
    [0.48, 0.72],
    [0.26, 0.92],
    [0.08, 0.82],
  ],
  right: [
    [0.52, 0.16],
    [0.82, 0.14],
    [0.94, 0.36],
    [0.9, 0.78],
    [0.64, 0.96],
    [0.5, 0.74],
  ],
  leftSeam: [
    [0.28, 0.2],
    [0.34, 0.5],
    [0.28, 0.86],
  ],
  rightSeam: [
    [0.7, 0.18],
    [0.66, 0.48],
    [0.74, 0.88],
  ],
  crack: [
    [0.48, 0.16],
    [0.44, 0.4],
    [0.5, 0.62],
    [0.46, 0.86],
  ],
  crackLeft: [
    [0.26, 0.14],
    [0.2, 0.32],
    [0.28, 0.5],
  ],
  crackRight: [
    [0.74, 0.14],
    [0.82, 0.32],
    [0.74, 0.5],
  ],
  chip: [
    [0.16, 0.12],
    [0.32, 0.08],
    [0.3, 0.22],
    [0.14, 0.2],
  ],
  gouge: [
    [0.66, 0.08],
    [0.86, 0.08],
    [0.92, 0.24],
    [0.74, 0.3],
    [0.62, 0.18],
  ],
  ruin: [
    {
      pts: [
        [0.04, 0.5],
        [0.18, 0.22],
        [0.34, 0.38],
        [0.28, 0.98],
        [0.04, 0.98],
      ],
      kind: 'left',
    },
    {
      pts: [
        [0.3, 0.55],
        [0.48, 0.16],
        [0.66, 0.32],
        [0.6, 0.98],
        [0.34, 0.98],
      ],
      kind: 'body',
    },
    {
      pts: [
        [0.62, 0.6],
        [0.8, 0.28],
        [0.96, 0.48],
        [0.94, 0.98],
        [0.66, 0.98],
      ],
      kind: 'right',
    },
    {
      pts: [
        [0.74, 0.74],
        [0.88, 0.56],
        [0.94, 0.78],
        [0.8, 0.98],
      ],
      kind: 'left',
    },
  ],
  ruinCrack: [
    [0.48, 0.24],
    [0.44, 0.52],
    [0.52, 0.84],
  ],
};

/** Зуб. Один острый пик, правый бок уходит пологим склоном. */
const SPIKE: Facet = {
  body: [
    [0.22, 0.98],
    [0.08, 0.72],
    [0.1, 0.42],
    [0.22, 0.18],
    [0.34, 0.06],
    [0.44, 0.02],
    [0.56, 0.12],
    [0.68, 0.24],
    [0.8, 0.38],
    [0.92, 0.56],
    [0.88, 0.8],
    [0.68, 0.96],
    [0.36, 0.98],
  ],
  left: [
    [0.14, 0.55],
    [0.24, 0.22],
    [0.42, 0.06],
    [0.5, 0.22],
    [0.36, 0.7],
    [0.16, 0.88],
  ],
  right: [
    [0.58, 0.28],
    [0.74, 0.36],
    [0.9, 0.55],
    [0.84, 0.86],
    [0.62, 0.94],
    [0.52, 0.55],
  ],
  leftSeam: [
    [0.36, 0.14],
    [0.3, 0.4],
    [0.22, 0.78],
  ],
  rightSeam: [
    [0.58, 0.22],
    [0.64, 0.48],
    [0.7, 0.8],
  ],
  crack: [
    [0.42, 0.08],
    [0.38, 0.3],
    [0.44, 0.52],
    [0.38, 0.78],
  ],
  crackLeft: [
    [0.26, 0.16],
    [0.18, 0.34],
    [0.26, 0.52],
  ],
  crackRight: [
    [0.66, 0.26],
    [0.76, 0.42],
    [0.68, 0.6],
  ],
  chip: [
    [0.34, 0.04],
    [0.48, 0.01],
    [0.5, 0.14],
    [0.34, 0.16],
  ],
  gouge: [
    [0.62, 0.2],
    [0.8, 0.28],
    [0.9, 0.48],
    [0.74, 0.52],
    [0.58, 0.36],
  ],
  ruin: [
    {
      pts: [
        [0.08, 0.42],
        [0.2, 0.12],
        [0.36, 0.28],
        [0.3, 0.98],
        [0.08, 0.98],
      ],
      kind: 'left',
    },
    {
      pts: [
        [0.32, 0.55],
        [0.46, 0.3],
        [0.58, 0.48],
        [0.52, 0.98],
        [0.34, 0.98],
      ],
      kind: 'body',
    },
    {
      pts: [
        [0.56, 0.7],
        [0.72, 0.42],
        [0.92, 0.58],
        [0.9, 0.98],
        [0.6, 0.98],
      ],
      kind: 'right',
    },
    {
      pts: [
        [0.7, 0.78],
        [0.84, 0.62],
        [0.92, 0.8],
        [0.76, 0.98],
      ],
      kind: 'left',
    },
  ],
  ruinCrack: [
    [0.38, 0.2],
    [0.34, 0.5],
    [0.42, 0.82],
  ],
};

/** Клин. Левый бок низкий, пик у правого края. */
const LEAN: Facet = {
  body: [
    [0.14, 0.96],
    [0.05, 0.7],
    [0.08, 0.48],
    [0.2, 0.36],
    [0.36, 0.3],
    [0.5, 0.18],
    [0.66, 0.08],
    [0.8, 0.03],
    [0.92, 0.16],
    [0.97, 0.4],
    [0.94, 0.68],
    [0.78, 0.9],
    [0.48, 0.98],
  ],
  left: [
    [0.08, 0.62],
    [0.18, 0.4],
    [0.38, 0.34],
    [0.4, 0.7],
    [0.22, 0.94],
    [0.08, 0.84],
  ],
  right: [
    [0.52, 0.28],
    [0.74, 0.08],
    [0.94, 0.28],
    [0.92, 0.68],
    [0.7, 0.94],
    [0.5, 0.62],
  ],
  leftSeam: [
    [0.22, 0.4],
    [0.28, 0.62],
    [0.2, 0.88],
  ],
  rightSeam: [
    [0.62, 0.2],
    [0.58, 0.48],
    [0.68, 0.86],
  ],
  crack: [
    [0.55, 0.16],
    [0.48, 0.36],
    [0.52, 0.58],
    [0.44, 0.82],
  ],
  crackLeft: [
    [0.28, 0.32],
    [0.2, 0.48],
    [0.3, 0.64],
  ],
  crackRight: [
    [0.74, 0.1],
    [0.84, 0.28],
    [0.76, 0.46],
  ],
  chip: [
    [0.18, 0.34],
    [0.34, 0.28],
    [0.32, 0.42],
    [0.16, 0.44],
  ],
  gouge: [
    [0.64, 0.06],
    [0.84, 0.02],
    [0.94, 0.2],
    [0.76, 0.28],
    [0.6, 0.16],
  ],
  ruin: [
    {
      pts: [
        [0.04, 0.62],
        [0.16, 0.4],
        [0.32, 0.5],
        [0.26, 0.98],
        [0.04, 0.98],
      ],
      kind: 'left',
    },
    {
      pts: [
        [0.28, 0.58],
        [0.44, 0.32],
        [0.58, 0.4],
        [0.52, 0.98],
        [0.3, 0.98],
      ],
      kind: 'body',
    },
    {
      pts: [
        [0.54, 0.55],
        [0.72, 0.16],
        [0.94, 0.36],
        [0.92, 0.98],
        [0.58, 0.98],
      ],
      kind: 'right',
    },
    {
      pts: [
        [0.74, 0.7],
        [0.88, 0.52],
        [0.96, 0.72],
        [0.8, 0.98],
      ],
      kind: 'left',
    },
  ],
  ruinCrack: [
    [0.5, 0.28],
    [0.46, 0.55],
    [0.54, 0.84],
  ],
};

const FACETS: Record<FacetVariant, Facet> = {
  ridge: RIDGE,
  slab: SLAB,
  spike: SPIKE,
  lean: LEAN,
};

function facetOf(variant: FacetVariant): Facet {
  return FACETS[variant] ?? RIDGE;
}

function standingNorms(facet: Facet): readonly Norm[] {
  return [facet.body, facet.left, facet.right];
}

function ruinNorms(facet: Facet): readonly Norm[] {
  return facet.ruin.map((chunk) => chunk.pts);
}

function hits(
  w: number,
  h: number,
  x: number,
  y: number,
  norms: readonly Norm[],
): boolean {
  const px = x + 0.5;
  const py = y + 0.5;
  for (const norm of norms) {
    if (inside(px, py, poly(w, h, norm))) {
      return true;
    }
  }
  return false;
}

function poly(
  w: number,
  h: number,
  norm: readonly (readonly [number, number])[],
): readonly [number, number][] {
  const x1 = Math.max(1, w - 1);
  const y1 = Math.max(1, h - 1);
  return norm.map(([u, v]) => [u * x1, v * y1]);
}

function fillStone(
  pix: Pix,
  pts: readonly [number, number][],
  kind: Kind,
): void {
  const box = bounds(pts);
  for (let y = box.top; y <= box.bottom; y += 1) {
    for (let x = box.left; x <= box.right; x += 1) {
      if (!inside(x + 0.5, y + 0.5, pts)) {
        continue;
      }
      pix.px(x, y, shade(x, y, pix.w, pix.h, kind));
    }
  }
}

/** Стык двух камней. Тёмная щель, не шов из овала. */
function seam(pix: Pix, pts: readonly [number, number][]): void {
  walk(pts, (x, y) => {
    if (!stoneAt(pix, x, y)) {
      return;
    }
    pix.px(x, y, palette.line);
    if (stoneAt(pix, x + 1, y)) {
      pix.px(x + 1, y, palette.stoneBand);
    }
  });
}

function fissure(pix: Pix, pts: readonly [number, number][]): void {
  walk(pts, (x, y) => {
    if (!stoneAt(pix, x, y)) {
      return;
    }
    const jag = (hash(x, y) % 3) - 1;
    const xx = x + jag;
    if (!stoneAt(pix, xx, y)) {
      return;
    }
    pix.px(xx, y, palette.line);
    if (stoneAt(pix, xx, y + 1) && hash(y, x) % 2 === 0) {
      pix.px(xx, y + 1, palette.joint);
    }
  });
}

/** Скол: дыра и тёмный край свежего излома. */
function bite(pix: Pix, pts: readonly [number, number][]): void {
  const box = bounds(pts);
  for (let y = box.top; y <= box.bottom; y += 1) {
    for (let x = box.left; x <= box.right; x += 1) {
      if (!inside(x + 0.5, y + 0.5, pts) || !stoneAt(pix, x, y)) {
        continue;
      }
      pix.erase(x, y);
    }
  }
  for (let y = box.top - 1; y <= box.bottom + 1; y += 1) {
    for (let x = box.left - 1; x <= box.right + 1; x += 1) {
      if (!stoneAt(pix, x, y) || !besideHole(pix, x, y)) {
        continue;
      }
      pix.px(x, y, hash(x, y) % 3 === 0 ? palette.line : palette.stoneBand);
    }
  }
}

/** Блик на верхнем левом крае грани. */
function litRim(pix: Pix): void {
  for (let y = 1; y < pix.h - 1; y += 1) {
    for (let x = 1; x < pix.w - 1; x += 1) {
      if (!stoneAt(pix, x, y)) {
        continue;
      }
      const openUp = !stoneAt(pix, x, y - 1) || !stoneAt(pix, x - 1, y - 1);
      if (!openUp) {
        continue;
      }
      if (hash(x, y) % 4 === 0) {
        continue;
      }
      pix.px(x, y, palette.creamLite);
    }
  }
}

function shade(x: number, y: number, w: number, h: number, kind: Kind): number {
  const u = x / Math.max(1, w - 1);
  const v = y / Math.max(1, h - 1);
  const plane = kind === 'body' ? bodyPlane(u, v) : chunkPlane(u, v, kind);
  const speck = hash(x, y) % 6 === 0;
  if (plane === 0) {
    if (v < 0.34) {
      return speck ? palette.cream : palette.creamLite;
    }
    return speck ? palette.stone : palette.stoneLite;
  }
  if (plane === 2) {
    if (v > 0.72) {
      return speck ? palette.joint : palette.stoneBand;
    }
    return speck ? palette.mount : palette.pebble;
  }
  if (speck) {
    return hash(y, x) % 2 === 0 ? palette.stoneLite : palette.stoneBand;
  }
  return v < 0.45 ? palette.pebble : palette.stone;
}

/** 0 — светлая грань, 1 — лоб, 2 — тень. Границы прямые, не по радиусу. */
function bodyPlane(u: number, v: number): 0 | 1 | 2 {
  const lit = 0.34 + (v - 0.15) * 0.06;
  const shadeLine = 0.58 + (v - 0.1) * 0.22;
  if (u < lit) {
    return 0;
  }
  if (u > shadeLine) {
    return 2;
  }
  return 1;
}

function chunkPlane(u: number, v: number, kind: Kind): 0 | 1 | 2 {
  const split = kind === 'left' ? 0.14 + v * 0.12 : 0.78 + (v - 0.5) * 0.1;
  if (kind === 'left') {
    return u < split ? 0 : 1;
  }
  return u > split ? 2 : 1;
}

function besideHole(pix: Pix, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) {
        continue;
      }
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= pix.w || yy >= pix.h) {
        return true;
      }
      if (pix.data[(yy * pix.w + xx) * 4 + 3]! < 16) {
        return true;
      }
    }
  }
  return false;
}

function stoneAt(pix: Pix, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= pix.w || y >= pix.h) {
    return false;
  }
  return pix.data[(y * pix.w + x) * 4 + 3]! > 16;
}

function walk(
  pts: readonly [number, number][],
  plot: (x: number, y: number) => void,
): void {
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    const steps = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      plot(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t));
    }
  }
}

function bounds(pts: readonly [number, number][]): Box {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const [x, y] of pts) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return {
    left: Math.max(0, Math.floor(left)),
    right: Math.ceil(right),
    top: Math.max(0, Math.floor(top)),
    bottom: Math.ceil(bottom),
  };
}

function inside(
  x: number,
  y: number,
  pts: readonly [number, number][],
): boolean {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y === yj > y) {
      continue;
    }
    const at = ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (x < at) {
      hit = !hit;
    }
  }
  return hit;
}
