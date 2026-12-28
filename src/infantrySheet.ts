/**
 * tools/draw_infantry.py. Ряд на каждую целую высоту от 8 до 45.
 * Вспышка задана в исходных пикселях от оси фигуры и от ступней.
 */
const poses = {
  frames: 7,
  run: 4,
  aim: 4,
  fire: 5,
  dead: 6,
} as const;

export const infantrySheet = {
  ...poses,
  key: 'infantry',
  url: 'assets/infantry.png',
  nativeHeight: 33,
  flash: { x: -2, rise: 14.5 },
} as const;

export const infantryOldSheet = {
  ...poses,
  key: 'infantry2',
  url: 'assets/infantry2.png',
  nativeHeight: 45,
  flash: { x: -0.5, rise: 20.5 },
} as const;

export const infantryLooks = [infantrySheet, infantryOldSheet] as const;
export type InfantryLook = (typeof infantryLooks)[number];

const first = 8;
const last = 45;

/** Над нужным рядом лежат ряды высотой first, first + 1, …, h − 1. */
export function infantryCell(height: number) {
  const h = Math.min(last, Math.max(first, Math.round(height)));
  const w = Math.ceil((11 * h) / 10);
  const row = ((h - first) * (h + first - 1)) / 2;
  return { w, h, row };
}

const largest = infantryCell(last);
export const atlasWidth = largest.w * poses.frames;
export const atlasHeight = largest.row + largest.h;
