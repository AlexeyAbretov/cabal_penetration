import { Pix } from './pix';

/**
 * Плотный пиксель. Дырка в один пиксель пехоту не показывает.
 * Снаружи силуэта маска не растёт: иначе кромка берёт землю под врагом.
 * Пустой край кадра показывает.
 */
export function shade(pix: Pix): Uint8Array {
  const w = pix.w;
  const h = pix.h;
  const src = pix.data;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (src[(y * w + x) * 4 + 3]! >= 128 || hole(src, w, h, x, y)) {
        mask[y * w + x] = 1;
      }
    }
  }
  return mask;
}

/** Клетка со всех сторон в чужих пикселях. Край кадра дыркой не считается. */
function hole(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
): boolean {
  for (let dy = -1; dy <= 1; dy += 1) {
    const yy = y + dy;
    if (yy < 0 || yy >= h) {
      return false;
    }
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) {
        continue;
      }
      const xx = x + dx;
      if (xx < 0 || xx >= w) {
        return false;
      }
      if (src[(yy * w + xx) * 4 + 3]! < 128) {
        return false;
      }
    }
  }
  return true;
}
