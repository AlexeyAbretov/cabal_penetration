import type { Pix } from './ink';

type Dot = { dx: number; dy: number; color: number };

export type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  quarter: number;
  tumble: number;
  spin: -1 | 1;
  pixels: Dot[];
  waterY: number;
  sortY: number;
  age: number;
};

/**
 * Видимые пиксели рвутся на куски. Кромку кровью не красим:
 * лужи под водолазом нет, кусок тонет со всплеском.
 */
export function tearBody(
  dots: readonly Pix[],
  blast: { x: number; y: number },
  waterY: number,
  sortY: number,
): Piece[] {
  const parts = split(dots);
  const pieces: Piece[] = [];
  for (const part of parts) {
    pieces.push(pieceOf(part, blast, waterY, sortY));
  }
  return pieces;
}

/** Кусок дошёл до воды или провисел слишком долго. */
export function stepPieces(
  pieces: readonly Piece[],
  delta: number,
  splash: (x: number, y: number) => void,
): Piece[] {
  const dt = delta / 1000;
  const next: Piece[] = [];
  for (const piece of pieces) {
    piece.age += delta;
    piece.vy += 920 * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.tumble += delta;
    if (piece.tumble >= 80) {
      const steps = Math.floor(piece.tumble / 80);
      piece.tumble -= steps * 80;
      piece.quarter = (piece.quarter + steps * piece.spin) & 3;
    }
    const drop = lowest(piece.pixels, piece.quarter);
    const sunk = piece.y + drop >= piece.waterY && piece.vy > 0;
    if (sunk || piece.age >= 1100) {
      splash(piece.x, piece.waterY);
      continue;
    }
    next.push(piece);
  }
  return next;
}

function pieceOf(
  dots: Pix[],
  blast: { x: number; y: number },
  waterY: number,
  sortY: number,
): Piece {
  let sx = 0;
  let sy = 0;
  for (const dot of dots) {
    sx += dot.x;
    sy += dot.y;
  }
  const cx = sx / dots.length;
  const cy = sy / dots.length;
  const flight = kick(cx, cy, blast);
  return {
    x: cx,
    y: cy,
    vx: flight.vx,
    vy: flight.vy,
    quarter: 0,
    tumble: 0,
    spin: Math.random() < 0.5 ? -1 : 1,
    pixels: dots.map((dot) => ({
      dx: dot.x - cx,
      dy: dot.y - cy,
      color: dot.color,
    })),
    waterY,
    sortY,
    age: 0,
  };
}

function kick(
  cx: number,
  cy: number,
  blast: { x: number; y: number },
): { vx: number; vy: number } {
  const dx = cx - blast.x;
  const dy = cy - blast.y;
  const dist = Math.hypot(dx, dy) || 1;
  const away = dx / dist;
  return {
    vx: away * 70 + (Math.random() - 0.5) * 80,
    vy: -(90 + Math.random() * 80),
  };
}

/** Те же доли, что у пехоты, без кровавой кромки. */
function split(dots: readonly Pix[]): Pix[][] {
  const first = dots[0];
  if (!first) {
    return [];
  }
  let minX = first.x;
  let maxX = first.x;
  let minY = first.y;
  let maxY = first.y;
  for (const dot of dots) {
    minX = Math.min(minX, dot.x);
    maxX = Math.max(maxX, dot.x);
    minY = Math.min(minY, dot.y);
    maxY = Math.max(maxY, dot.y);
  }
  const height = maxY - minY + 1;
  const width = maxX - minX + 1;
  const legY = minY + height * 0.64;
  const mid = (minX + maxX) / 2;
  const arm = Math.max(2, width * 0.22);
  const left: Pix[] = [];
  const right: Pix[] = [];
  const body: Pix[] = [];
  const legs: Pix[] = [];
  for (const dot of dots) {
    if (dot.y >= legY) {
      legs.push(dot);
      continue;
    }
    if (dot.x < mid - arm) {
      left.push(dot);
    } else if (dot.x > mid + arm) {
      right.push(dot);
    } else {
      body.push(dot);
    }
  }
  return [left, right, body, legs].filter((bin) => bin.length >= 3);
}

function lowest(pixels: readonly Dot[], quarter: number): number {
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
