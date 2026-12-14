import { hash, type Pix } from '../../../gfx/pix';
import { palette } from '../../../palette';

/**
 * Лес за горизонтом 2-4. Абстрактная кромка, не овальные кроны.
 * Дальше рваная тёмная масса. У горизонта только кусты.
 * Просвета неба нет.
 */

export function paintTreeline(pix: Pix, skyH: number): void {
  if (skyH <= 0) {
    return;
  }
  paintThicket(pix, skyH);
  paintMass(pix, skyH);
  layFront(pix, skyH);
}

/** Вертикальные полосы листвы на всё небо. */
function paintThicket(pix: Pix, skyH: number): void {
  for (let x = 0; x < pix.w; x += 1) {
    let y = 0;
    while (y < skyH) {
      const run = 4 + (hash(x, y) % 11);
      const end = Math.min(skyH, y + run);
      const color = hash(x >> 1, y) % 4 === 0 ? palette.leaf : palette.leafDark;
      for (let yy = y; yy < end; yy += 1) {
        pix.px(x, yy, color);
      }
      y = end;
    }
  }
}

/** Сплошная кромка у горизонта: высота скачет, форма не замкнута. */
function paintMass(pix: Pix, skyH: number): void {
  let x = 0;
  let n = 0;
  while (x < pix.w) {
    const span = 5 + (hash(n, 2) % 9);
    const high = 12 + (hash(n, 3) % 26);
    for (let dx = 0; dx < span && x + dx < pix.w; dx += 1) {
      const nick = hash(n, dx) % 6;
      const top = skyH - high + nick;
      column(pix, x + dx, top, skyH, false);
    }
    x += span;
    n += 1;
  }
}

function layFront(pix: Pix, skyH: number): void {
  let x = -4;
  let n = 0;
  while (x < pix.w + 6) {
    const span = paintBush(pix, skyH, x, n);
    x += span + 4 + (hash(n, 9) % 7);
    n += 1;
  }
}

function paintBush(pix: Pix, skyH: number, x: number, n: number): number {
  const width = 16 + (hash(n, 1) % 14);
  const slabs = 2 + (hash(n, 2) % 2);
  let y = skyH + 3;
  let cx = x + width / 2;
  let w = width;
  for (let i = 0; i < slabs; i += 1) {
    const h = 4 + (hash(n, 12 + i) % 3);
    w = Math.max(8, w - (hash(n, 14 + i) % 3));
    cx += (hash(n, 16 + i) % 3) - 1;
    band(pix, cx, y - h, w, h, n + 50 + i, true);
    y -= h;
  }
  return width;
}

function band(
  pix: Pix,
  cx: number,
  top: number,
  width: number,
  height: number,
  seed: number,
  near: boolean,
): void {
  const left = Math.round(cx - width / 2);
  for (let y = top; y < top + height; y += 1) {
    const cutL = hash(seed, y) % 3;
    const cutR = hash(seed + 1, y) % 3;
    const x0 = left + cutL;
    const x1 = left + width - 1 - cutR;
    for (let x = x0; x <= x1; x += 1) {
      pix.px(x, y, leafAt(x, y, near));
    }
  }
}

function column(
  pix: Pix,
  x: number,
  top: number,
  foot: number,
  near: boolean,
): void {
  for (let y = top; y < foot; y += 1) {
    pix.px(x, y, leafAt(x, y, near));
  }
}

function leafAt(x: number, y: number, near: boolean): number {
  const n = hash(x >> 1, y >> 1);
  if (!near) {
    return n % 5 === 0 ? palette.leaf : palette.leafDark;
  }
  if (n % 8 === 0) {
    return palette.leafLite;
  }
  if (n % 4 === 0) {
    return palette.leafDark;
  }
  return palette.leaf;
}
