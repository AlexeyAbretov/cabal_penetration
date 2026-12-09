import type Phaser from 'phaser';
import { diver } from '../constants';
import type { Cover } from '../cover';
import { pointHidden } from '../cover';
import { frameInk } from '../gfx/frameInk';
import type { HitBox } from '../hit';

export type Pix = { x: number; y: number; color: number };

/** Красная метка на стволе. В игру не входит. */
const marker = 0xed1c24;

export type FrameCache = {
  scene: Phaser.Scene;
  pixels: Map<string, ImageData>;
};

export function readFrame(cache: FrameCache, key: string): ImageData | null {
  const cached = cache.pixels.get(key);
  if (cached) {
    return cached;
  }
  if (!cache.scene.textures.exists(key)) {
    return null;
  }
  const source = cache.scene.textures
    .get(key)
    .getSourceImage() as CanvasImageSource;
  const width = sourceWidth(source);
  const height = sourceHeight(source);
  if (width < 1 || height < 1) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  const data = ctx.getImageData(0, 0, width, height);
  cache.pixels.set(key, data);
  return data;
}

/** Первая скрытая строка. Выше неё тело торчит из воды. */
export function cutRow(image: ImageData, shown: number): number {
  const ink = frameInk(image.data, image.width, image.height, image.width, 0);
  if (!ink) {
    return Math.round(image.height * shown);
  }
  const body = ink.y1 - ink.y0 + 1;
  return ink.y0 + Math.max(1, Math.round(body * shown));
}

export function visibleBox(
  image: ImageData,
  cut: number,
  flip: boolean,
  x: number,
  waterY: number,
): HitBox | null {
  const spot = fitPlace(image, cut, x, waterY);
  let x0 = spot.dw;
  let y0 = spot.dh;
  let x1 = -1;
  let y1 = -1;
  for (let dy = 0; dy < spot.dh; dy += 1) {
    for (let dx = 0; dx < spot.dw; dx += 1) {
      if (fitColor(image, spot, flip, dx, dy) === null) {
        continue;
      }
      if (dx < x0) {
        x0 = dx;
      }
      if (dy < y0) {
        y0 = dy;
      }
      if (dx > x1) {
        x1 = dx;
      }
      if (dy > y1) {
        y1 = dy;
      }
    }
  }
  if (x1 < 0) {
    return null;
  }
  return {
    left: spot.left + x0,
    right: spot.left + x1 + 1,
    top: spot.top + y0,
    bottom: spot.top + y1 + 1,
  };
}

export function visibleDots(
  image: ImageData,
  cut: number,
  flip: boolean,
  x: number,
  waterY: number,
): Pix[] {
  const spot = fitPlace(image, cut, x, waterY);
  const dots: Pix[] = [];
  for (let dy = 0; dy < spot.dh; dy += 1) {
    for (let dx = 0; dx < spot.dw; dx += 1) {
      const color = fitColor(image, spot, flip, dx, dy);
      if (color === null) {
        continue;
      }
      dots.push({ x: spot.left + dx, y: spot.top + dy, color });
    }
  }
  return dots;
}

/** Хотя бы один видимый пиксель не закрыт ближним объектом. */
export function figureOpen(
  image: ImageData,
  cut: number,
  flip: boolean,
  x: number,
  waterY: number,
  covers: readonly Cover[],
): boolean {
  const spot = fitPlace(image, cut, x, waterY);
  const sole = Math.round(waterY);
  for (let dy = 0; dy < spot.dh; dy += 1) {
    for (let dx = 0; dx < spot.dw; dx += 1) {
      if (fitColor(image, spot, flip, dx, dy) === null) {
        continue;
      }
      const px = spot.left + dx + 0.5;
      const py = spot.top + dy + 0.5;
      if (!pointHidden(px, py, sole, covers)) {
        return true;
      }
    }
  }
  return false;
}

/** Куда лечь кадр: пехота 48, стойка водолаза 64. */
export type FitPlace = {
  left: number;
  top: number;
  dw: number;
  dh: number;
  cut: number;
  fw: number;
};

export function fitPlace(
  image: ImageData,
  cut: number,
  x: number,
  waterY: number,
): FitPlace {
  const fw = image.width;
  const last = Math.min(cut, image.height);
  const dw = Math.max(1, Math.round(fw * diver.fit));
  const dh = Math.max(1, Math.round(last * diver.fit));
  return {
    left: Math.round(x - dw / 2),
    top: Math.round(waterY - dh),
    dw,
    dh,
    cut: last,
    fw,
  };
}

/** Пиксель сжатого кадра. Пусто и красная метка — null. */
export function fitColor(
  image: ImageData,
  spot: FitPlace,
  flip: boolean,
  dx: number,
  dy: number,
): number | null {
  const sx = Math.min(spot.fw - 1, Math.floor((dx * spot.fw) / spot.dw));
  const sy = Math.min(spot.cut - 1, Math.floor((dy * spot.cut) / spot.dh));
  return pixelAt(image, flip ? spot.fw - 1 - sx : sx, sy);
}

/** Строка ниже среза. step 0 — первая скрытая строка кадра. */
export function belowColor(
  image: ImageData,
  spot: FitPlace,
  flip: boolean,
  dx: number,
  step: number,
): number | null {
  const shown = Math.min(
    spot.cut - 1,
    Math.floor(((spot.dh - 1) * spot.cut) / spot.dh),
  );
  const sy = shown + 1 + step;
  if (sy >= image.height) {
    return null;
  }
  const sx = Math.min(spot.fw - 1, Math.floor((dx * spot.fw) / spot.dw));
  return pixelAt(image, flip ? spot.fw - 1 - sx : sx, sy);
}

function pixelAt(image: ImageData, x: number, y: number): number | null {
  const i = (y * image.width + x) * 4;
  if ((image.data[i + 3] ?? 0) < 16) {
    return null;
  }
  const color =
    ((image.data[i] ?? 0) << 16) |
    ((image.data[i + 1] ?? 0) << 8) |
    (image.data[i + 2] ?? 0);
  if (color === marker) {
    return null;
  }
  return color;
}

function sourceWidth(source: CanvasImageSource): number {
  if (source instanceof HTMLImageElement) {
    return source.naturalWidth;
  }
  if (source instanceof HTMLCanvasElement) {
    return source.width;
  }
  if (source instanceof ImageBitmap) {
    return source.width;
  }
  return 0;
}

function sourceHeight(source: CanvasImageSource): number {
  if (source instanceof HTMLImageElement) {
    return source.naturalHeight;
  }
  if (source instanceof HTMLCanvasElement) {
    return source.height;
  }
  if (source instanceof ImageBitmap) {
    return source.height;
  }
  return 0;
}
