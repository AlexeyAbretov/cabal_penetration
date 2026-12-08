import type { HitBox } from '../../hit';
import { Pix } from '../pix';

export { shade } from '../shade';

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
