import { Pix } from './pix';

type OpaqueBox = { x: number; y: number; w: number; h: number };

/** Непрозрачный bbox. Низ совпадает с подошвой здания. */
function opaqueBox(pix: Pix): OpaqueBox | null {
  let minX = pix.w;
  let minY = pix.h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < pix.h; y += 1) {
    for (let x = 0; x < pix.w; x += 1) {
      if (pix.data[(y * pix.w + x) * 4 + 3]! < 128) {
        continue;
      }
      if (x < minX) {
        minX = x;
      }
      if (y < minY) {
        minY = y;
      }
      if (x > maxX) {
        maxX = x;
      }
      if (y > maxY) {
        maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return null;
  }
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * Масштаб листа под марк w×h. Низ bbox — строка h−1, без масштаба по соседу.
 */
export function stampBuildingSheetAtFoot(
  src: Pix,
  w: number,
  h: number,
  mirror: boolean,
): Pix | null {
  if (w < 2 || h < 2) {
    return null;
  }
  const box = opaqueBox(src);
  if (!box) {
    return null;
  }
  const { x: x0, y: y0, w: bw, h: bh } = box;
  const pix = new Pix(w, h);
  for (let dy = 0; dy < h; dy += 1) {
    const sy = y0 + Math.min(bh - 1, Math.floor(((dy + 0.5) * bh) / h));
    for (let dx = 0; dx < w; dx += 1) {
      const tx = mirror ? w - 1 - dx : dx;
      const sx = x0 + Math.min(bw - 1, Math.floor(((tx + 0.5) * bw) / w));
      const si = (sy * src.w + sx) * 4;
      const a = src.data[si + 3]!;
      if (a < 16) {
        continue;
      }
      const di = (dy * w + dx) * 4;
      pix.data[di] = src.data[si]!;
      pix.data[di + 1] = src.data[si + 1]!;
      pix.data[di + 2] = src.data[si + 2]!;
      pix.data[di + 3] = a;
    }
  }
  return pix;
}
