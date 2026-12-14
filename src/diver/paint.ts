import type Phaser from 'phaser';
import { diver } from '../constants';
import type { Cover } from '../cover';
import { pointHidden } from '../cover';
import type { Limb } from '../infantry';
import { palette } from '../palette';
import { turn } from './sink';
import {
  belowColor,
  cutRow,
  fitColor,
  fitPlace,
  readFrame,
  type FrameCache,
} from './ink';
import type { Piece } from './sink';

export type Stamp = {
  y: number;
  x: number;
  waterY: number;
  key: string;
  flip: boolean;
  shown: number;
};

export function drawDivers(
  gfx: Phaser.GameObjects.Graphics,
  stamps: readonly Stamp[],
  pieces: readonly Piece[],
  drops: readonly Limb[],
  covers: readonly Cover[],
  cache: FrameCache,
): void {
  gfx.clear();
  const marks: (
    | { y: number; stamp: Stamp }
    | { y: number; piece: Piece }
    | { y: number; drop: Limb }
  )[] = [
    ...stamps.map((stamp) => ({ y: stamp.y, stamp })),
    ...pieces.map((piece) => ({ y: piece.sortY, piece })),
    ...drops.map((drop) => ({ y: drop.sortY, drop })),
  ];
  marks.sort((a, b) => a.y - b.y);
  for (const mark of marks) {
    if ('drop' in mark) {
      paintDrop(gfx, mark.drop, covers);
    } else if ('piece' in mark) {
      paintPiece(gfx, mark.piece, covers);
    } else {
      paintStamp(gfx, mark.stamp, covers, cache);
    }
  }
}

function paintStamp(
  gfx: Phaser.GameObjects.Graphics,
  stamp: Stamp,
  covers: readonly Cover[],
  cache: FrameCache,
): void {
  if (stamp.shown <= 0) {
    return;
  }
  const image = readFrame(cache, stamp.key);
  if (!image) {
    fallback(gfx, stamp, covers);
    return;
  }
  const spot = fitPlace(
    image,
    cutRow(image, stamp.shown),
    stamp.x,
    stamp.waterY,
  );
  const sole = Math.round(stamp.waterY);
  for (let dy = 0; dy < spot.dh; dy += 1) {
    const fromWater = spot.dh - 1 - dy;
    const look = hemLook(fromWater);
    paintLine(
      gfx,
      spot.top + dy,
      spot.left,
      spot.dw,
      look.alpha,
      look.keep,
      fromWater,
      sole,
      covers,
      (dx) => fitColor(image, spot, stamp.flip, dx, dy),
    );
  }
  for (let i = 0; i < diver.sink; i += 1) {
    const look = sinkLook(i);
    paintLine(
      gfx,
      spot.top + spot.dh + i,
      spot.left,
      spot.dw,
      look.alpha,
      look.keep,
      diver.hem + i,
      sole,
      covers,
      (dx) => belowColor(image, spot, stamp.flip, dx, i),
    );
  }
}

function fallback(
  gfx: Phaser.GameObjects.Graphics,
  stamp: Stamp,
  covers: readonly Cover[],
): void {
  const sole = Math.round(stamp.waterY);
  const h = Math.round(28 * diver.fit);
  const w = Math.round(16 * diver.fit);
  const left = Math.round(stamp.x - w / 2);
  const top = sole - h;
  if (pointHidden(stamp.x, top + h / 2, sole, covers)) {
    return;
  }
  const fade = Math.min(diver.hem, h);
  const solid = h - fade;
  if (solid > 0) {
    gfx.fillStyle(palette.enemy, 1);
    gfx.fillRect(left, top, w, solid);
  }
  for (let i = 0; i < fade; i += 1) {
    const look = hemLook(fade - 1 - i);
    gfx.fillStyle(palette.enemy, look.alpha);
    gfx.fillRect(left, top + solid + i, w, 1);
  }
}

/** Нижние строки редеют к воде. Выше кромки тело плотное. */
function hemLook(fromWater: number): { alpha: number; keep: number } {
  if (fromWater >= diver.hem) {
    return { alpha: 1, keep: 4 };
  }
  const t = (fromWater + 1) / (diver.hem + 1);
  return { alpha: 0.2 + 0.8 * t, keep: fromWater === 0 ? 2 : 4 };
}

/** Под кромкой тело ещё видно и быстро сходит на нет. */
function sinkLook(step: number): { alpha: number; keep: number } {
  const t = 1 - step / diver.sink;
  return { alpha: 0.22 * t, keep: step === 0 ? 2 : 1 };
}

function columnOn(dx: number, band: number, keep: number): boolean {
  if (keep >= 4) {
    return true;
  }
  return ((dx + band * 2) & 3) < keep;
}

function paintLine(
  gfx: Phaser.GameObjects.Graphics,
  y: number,
  left: number,
  width: number,
  alpha: number,
  keep: number,
  band: number,
  sole: number,
  covers: readonly Cover[],
  colorAt: (dx: number) => number | null,
): void {
  let runX = 0;
  let runW = 0;
  let runColor = 0;
  const flush = (): void => {
    if (runW <= 0) {
      return;
    }
    gfx.fillStyle(runColor, alpha);
    gfx.fillRect(runX, y, runW, 1);
    runW = 0;
  };
  for (let dx = 0; dx < width; dx += 1) {
    if (!columnOn(dx, band, keep)) {
      flush();
      continue;
    }
    const color = colorAt(dx);
    if (color === null) {
      flush();
      continue;
    }
    if (pointHidden(left + dx + 0.5, y + 0.5, sole, covers)) {
      flush();
      continue;
    }
    const px = left + dx;
    if (runW > 0 && color === runColor && px === runX + runW) {
      runW += 1;
    } else {
      flush();
      runX = px;
      runW = 1;
      runColor = color;
    }
  }
  flush();
}

function paintPiece(
  gfx: Phaser.GameObjects.Graphics,
  piece: Piece,
  covers: readonly Cover[],
): void {
  const sole = Math.round(piece.waterY);
  for (const pixel of piece.pixels) {
    const spun = turn(pixel.dx, pixel.dy, piece.quarter);
    const x = Math.round(piece.x + spun.x);
    const y = Math.round(piece.y + spun.y);
    if (y >= sole) {
      continue;
    }
    if (pointHidden(x + 0.5, y + 0.5, sole, covers)) {
      continue;
    }
    gfx.fillStyle(pixel.color, 1);
    gfx.fillRect(x, y, 1, 1);
  }
}

/** Капля гаснет, пока летит, и садится на кромку воды. */
function paintDrop(
  gfx: Phaser.GameObjects.Graphics,
  drop: Limb,
  covers: readonly Cover[],
): void {
  const alpha = Math.max(0, drop.life / drop.max);
  if (alpha <= 0) {
    return;
  }
  const sole = Math.round(drop.foot);
  for (const pixel of drop.pixels) {
    const x = Math.round(drop.x + pixel.dx);
    const y = Math.round(drop.y + pixel.dy);
    if (y > sole) {
      continue;
    }
    if (pointHidden(x + 0.5, y + 0.5, sole, covers)) {
      continue;
    }
    gfx.fillStyle(pixel.color, alpha);
    gfx.fillRect(x, y, 1, 1);
  }
}
