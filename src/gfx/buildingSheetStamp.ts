import { Pix } from './pix';
import { opaqueBox } from './sheetPix';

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
