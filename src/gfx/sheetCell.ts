import Phaser from 'phaser';
import { Pix } from './pix';

/** Пиксели холста текстуры. Чужой источник и крошечный лист — пусто. */
export function sheetPixels(
  scene: Phaser.Scene,
  key: string,
): ImageData | null {
  if (!scene.textures.exists(key)) {
    return null;
  }
  const image = scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
  if (typeof image.getContext !== 'function') {
    return null;
  }
  const ctx = image.getContext('2d');
  if (!ctx || image.width < 2 || image.height < 2) {
    return null;
  }
  return ctx.getImageData(0, 0, image.width, image.height);
}

/** Клетка листа. Почти пустая в полёт не идёт. */
export function cropCell(
  src: ImageData,
  x: number,
  y: number,
  w: number,
  h: number,
): Pix | null {
  if (w < 1 || h < 1 || x + w > src.width || y + h > src.height) {
    return null;
  }
  const pix = new Pix(w, h);
  let solid = 0;
  const row = src.width * 4;
  for (let yy = 0; yy < h; yy += 1) {
    for (let xx = 0; xx < w; xx += 1) {
      const from = (y + yy) * row + (x + xx) * 4;
      const i = (yy * w + xx) * 4;
      pix.data[i] = src.data[from] ?? 0;
      pix.data[i + 1] = src.data[from + 1] ?? 0;
      pix.data[i + 2] = src.data[from + 2] ?? 0;
      pix.data[i + 3] = src.data[from + 3] ?? 0;
      if ((src.data[from + 3] ?? 0) > 20) {
        solid += 1;
      }
    }
  }
  if (solid < 4) {
    return null;
  }
  return pix;
}

/**
 * Скорость от середины. Середина берёт случайный угол, край — свой.
 * Сила и подъём задаёт вызывающий.
 */
export function fling(
  dx: number,
  dy: number,
  kickMin: number,
  kickSpan: number,
  liftMin: number,
  liftSpan: number,
): { vx: number; vy: number } {
  const reach = Math.hypot(dx, dy);
  let ang = reach < 3 ? Math.random() * Math.PI * 2 : Math.atan2(dy, dx);
  ang += (Math.random() - 0.5) * 0.8;
  const kick = kickMin + Math.random() * kickSpan;
  return {
    vx: Math.cos(ang) * kick,
    vy: Math.sin(ang) * kick - liftMin - Math.random() * liftSpan,
  };
}
