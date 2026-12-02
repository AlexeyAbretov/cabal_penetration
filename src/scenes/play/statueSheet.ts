import Phaser from 'phaser';
import type { StatueVariant } from '../../types/statue';
import { Pix } from './pix';

/**
 * Целые статуи: fox, goat, crane. Трещины и руина — код.
 * Файлы: public/assets/statue-*.png, прозрачный фон.
 */
export const statueAssets = {
  fox: { key: 'statue-fox-intact', url: 'assets/statue-fox.png' },
  goat: { key: 'statue-goat-intact', url: 'assets/statue-goat.png' },
  crane: { key: 'statue-crane-intact', url: 'assets/statue-crane.png' },
} as const satisfies Record<
  StatueVariant,
  { readonly key: string; readonly url: string }
>;

type Sheet = {
  pix: Pix;
  x: number;
  y: number;
  w: number;
  h: number;
};

const sheets: Partial<Record<StatueVariant, Sheet>> = {};

export function captureStatueSheets(scene: Phaser.Scene): void {
  for (const variant of Object.keys(statueAssets) as StatueVariant[]) {
    if (sheets[variant]) {
      continue;
    }
    const asset = statueAssets[variant];
    const row = readSheet(scene, asset.key);
    if (row) {
      sheets[variant] = row;
    }
  }
}

/** Масштаб листа в w×h, подошва по нижнему ряду. Без трещин. */
export function stampStatueSheet(
  w: number,
  h: number,
  variant: StatueVariant,
): Pix | null {
  const sheet = sheets[variant];
  if (!sheet || w < 2 || h < 2) {
    return null;
  }
  const pix = new Pix(w, h);
  const { pix: src, x, y, w: sw, h: sh } = sheet;
  for (let dy = 0; dy < h; dy += 1) {
    const sy = y + Math.min(sh - 1, Math.floor(((dy + 0.5) * sh) / h));
    for (let dx = 0; dx < w; dx += 1) {
      const sx = x + Math.min(sw - 1, Math.floor(((dx + 0.5) * sw) / w));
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

function readSheet(scene: Phaser.Scene, key: string): Sheet | null {
  if (!scene.textures.exists(key)) {
    return null;
  }
  const source = scene.textures.get(key).getSourceImage();
  if (
    !(source instanceof HTMLImageElement) &&
    !(source instanceof HTMLCanvasElement)
  ) {
    return null;
  }
  const w =
    source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const h =
    source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (w < 1 || h < 1) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  const pix = new Pix(w, h);
  pix.data.set(ctx.getImageData(0, 0, w, h).data);
  const box = opaqueBox(pix);
  if (!box) {
    return null;
  }
  return { pix, ...box };
}

function opaqueBox(
  pix: Pix,
): { x: number; y: number; w: number; h: number } | null {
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
