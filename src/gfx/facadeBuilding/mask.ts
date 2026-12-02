import type { HitBox } from '../../combat';
import { Pix } from '../pix';

export function easeIn(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u;
}

export function sinkArt(src: Pix, dy: number): Pix {
  const out = new Pix(src.w, src.h);
  const shift = Math.max(0, Math.min(src.h, dy));
  const row = src.w * 4;
  for (let y = 0; y < src.h - shift; y += 1) {
    const from = y * row;
    out.data.set(src.data.subarray(from, from + row), (y + shift) * row);
  }
  return out;
}

export function facadeBox(
  rootX: number,
  rootY: number,
  w: number,
  h: number,
): HitBox {
  return {
    left: rootX - w / 2,
    right: rootX + w / 2,
    top: rootY - h,
    bottom: rootY,
  };
}

export function plinthBand(
  rootX: number,
  rootY: number,
  w: number,
): { left: number; right: number; bottom: number } {
  return {
    left: rootX - w / 2,
    right: rootX + w / 2,
    bottom: rootY,
  };
}

export function shade(pix: Pix): Uint8Array {
  const mask = new Uint8Array(pix.w * pix.h);
  const src = pix.data;
  for (let y = 0; y < pix.h; y += 1) {
    for (let x = 0; x < pix.w; x += 1) {
      let solid = false;
      for (let dy = -1; dy <= 1 && !solid; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= pix.h) {
          continue;
        }
        const row = yy * pix.w;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= pix.w) {
            continue;
          }
          if (src[(row + xx) * 4 + 3]! < 128) {
            continue;
          }
          solid = true;
          break;
        }
      }
      if (solid) {
        mask[y * pix.w + x] = 1;
      }
    }
  }
  return mask;
}

export function maskOpaque(
  mask: Uint8Array | null,
  rootX: number,
  rootY: number,
  w: number,
  h: number,
  x: number,
  y: number,
): boolean {
  if (!mask) {
    return false;
  }
  const lx = Math.floor(x - (rootX - w / 2));
  const ly = Math.floor(y - (rootY - h));
  if (lx < 0 || ly < 0 || lx >= w || ly >= h) {
    return false;
  }
  return mask[ly * w + lx] === 1;
}
