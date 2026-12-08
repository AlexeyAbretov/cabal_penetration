import { palette } from '../palette';

export type Pix = { x: number; y: number; color: number };

export type Dot = { dx: number; dy: number; color: number };

export type LimbKind = 'head' | 'torso' | 'armL' | 'armR' | 'legL' | 'legR';

export type Part = { kind: LimbKind; dots: Pix[] };

/**
 * Доли роста: голова, руки с торсом, ноги. Узкий край сливается с соседом, а не
 * летит крошкой.
 */
export function carve(dots: Pix[]): Part[] {
  const first = dots[0];
  if (!first) {
    return [];
  }
  let minX = first.x;
  let maxX = first.x;
  let minY = first.y;
  let maxY = first.y;
  for (const dot of dots) {
    if (dot.x < minX) {
      minX = dot.x;
    }
    if (dot.x > maxX) {
      maxX = dot.x;
    }
    if (dot.y < minY) {
      minY = dot.y;
    }
    if (dot.y > maxY) {
      maxY = dot.y;
    }
  }
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const headY = minY + height * 0.3;
  const legY = minY + height * 0.64;
  const mid = (minX + maxX) / 2;
  const arm = Math.max(2, width * 0.22);
  const bins: Record<LimbKind, Pix[]> = {
    head: [],
    torso: [],
    armL: [],
    armR: [],
    legL: [],
    legR: [],
  };
  for (const dot of dots) {
    if (dot.y < headY) {
      if (dot.x < mid - arm) {
        bins.armL.push(dot);
      } else if (dot.x > mid + arm) {
        bins.armR.push(dot);
      } else {
        bins.head.push(dot);
      }
    } else if (dot.y >= legY) {
      if (dot.x < mid) {
        bins.legL.push(dot);
      } else {
        bins.legR.push(dot);
      }
    } else if (dot.x < mid - arm) {
      bins.armL.push(dot);
    } else if (dot.x > mid + arm) {
      bins.armR.push(dot);
    } else {
      bins.torso.push(dot);
    }
  }
  absorb(bins.armL, bins.torso, 3);
  absorb(bins.armR, bins.torso, 3);
  if (bins.legL.length < 3) {
    absorb(bins.legL, bins.legR, 3);
  } else if (bins.legR.length < 3) {
    absorb(bins.legR, bins.legL, 3);
  }
  absorb(bins.legL, bins.torso, 3);
  absorb(bins.legR, bins.torso, 3);
  absorb(bins.head, bins.torso, 3);
  seam(bins.head, (dot) => dot.y >= headY - 1);
  seam(bins.legL, (dot) => dot.y <= legY);
  seam(bins.legR, (dot) => dot.y <= legY);
  seam(bins.armL, (dot) => dot.x >= mid - arm - 1);
  seam(bins.armR, (dot) => dot.x <= mid + arm + 1);
  seam(bins.torso, (dot) => dot.y <= headY + 1 || dot.y >= legY - 1);
  const order: LimbKind[] = ['legL', 'legR', 'torso', 'armL', 'armR', 'head'];
  return order
    .filter((kind) => bins[kind].length >= 3)
    .map((kind) => ({ kind, dots: bins[kind] }));
}

function absorb(small: Pix[], into: Pix[], min: number): void {
  if (small.length >= min) {
    return;
  }
  into.push(...small);
  small.length = 0;
}

function seam(dots: Pix[], edge: (dot: Pix) => boolean): void {
  for (const dot of dots) {
    if (edge(dot)) {
      dot.color = palette.blood;
    }
  }
}

export function lowest(pixels: readonly Dot[], quarter: number): number {
  let max = 0;
  for (const pixel of pixels) {
    const y = turn(pixel.dx, pixel.dy, quarter).y;
    if (y > max) {
      max = y;
    }
  }
  return max;
}

export function turn(
  dx: number,
  dy: number,
  quarter: number,
): { x: number; y: number } {
  const q = quarter & 3;
  if (q === 1) {
    return { x: -dy, y: dx };
  }
  if (q === 2) {
    return { x: -dx, y: -dy };
  }
  if (q === 3) {
    return { x: dy, y: -dx };
  }
  return { x: dx, y: dy };
}
