import type Phaser from 'phaser';
import { palette } from '../palette';
import { hash, lerpColor } from './pix';

/**
 * Поясница на кромке. Нижняя половина кадра остаётся под водой:
 * спрайт держит верх, кромка тает, ещё несколько строк просвечивают.
 */
const above = 0.5;
const hemRows = 4;
const sinkRows = 6;

type Sheet = {
  key: string;
  w: number;
  h: number;
  data: Uint8ClampedArray;
};

type Measure = {
  fw: number;
  fh: number;
  ox: number;
  oy: number;
  solid: number;
  mid: number;
  sinkEnd: number;
  sheet: Sheet | null;
};

let cached: Sheet | null = null;

export type Waterline = { x: number; y: number };

/** Срез кадра: ступни на месте, виден верх до половины тела. */
export function wadeCrop(sprite: Phaser.GameObjects.Sprite): Waterline | null {
  const box = measure(sprite);
  if (!box) {
    return null;
  }
  sprite.setCrop(0, 0, box.fw, box.solid);
  return {
    x: sprite.x,
    y: sprite.y + (box.mid - box.fh * sprite.originY) * sprite.scaleY,
  };
}

/** Кромка и ноги под ней. Спрайт уже обрезан, здесь только то, что тает. */
export function paintWade(
  gfx: Phaser.GameObjects.Graphics,
  sprite: Phaser.GameObjects.Sprite,
  alpha: number,
): void {
  const box = measure(sprite);
  if (!box?.sheet || alpha <= 0) {
    return;
  }
  const dw = Math.max(1, Math.round(box.fw * sprite.scaleX));
  const dh = Math.max(1, Math.round(box.fh * sprite.scaleY));
  const left = Math.round(sprite.x - dw * sprite.originX);
  const top = Math.round(sprite.y - dh * sprite.originY);
  const y0 = Math.max(0, Math.floor(((box.solid - 1) * dh) / box.fh));
  const y1 = Math.min(dh, Math.ceil((box.sinkEnd * dh) / box.fh));
  let foamed = false;
  for (let dy = y0; dy < y1; dy += 1) {
    const sy = Math.min(box.fh - 1, Math.floor((dy * box.fh) / dh));
    if (sy < box.solid - 1 || sy >= box.sinkEnd) {
      continue;
    }
    paintLine(gfx, box, left, top + dy, dw, sy, alpha);
    if (!foamed && sy >= box.mid) {
      foamed = true;
      paintFoam(gfx, box, left, top + dy, dw, sy, alpha);
    }
  }
}

export function clearWade(sprite: Phaser.GameObjects.Sprite): void {
  if (sprite.isCropped) {
    sprite.setCrop();
  }
}

function measure(sprite: Phaser.GameObjects.Sprite): Measure | null {
  const frame = sprite.frame;
  if (!frame || frame.width < 1 || frame.height < 1) {
    return null;
  }
  const fw = frame.width;
  const fh = frame.height;
  const sheet = sheetOf(sprite);
  const span = sheet ? opaqueRows(sheet, frame.cutX, frame.cutY, fw, fh) : null;
  const body = span ? span.y1 - span.y0 + 1 : fh;
  const head = span ? span.y0 : 0;
  const mid = Math.min(fh - 1, head + Math.max(1, Math.round(body * above)));
  const solid = Math.max(1, mid - hemRows);
  if (solid >= fh) {
    return null;
  }
  const sinkEnd = Math.min(fh, mid + sinkRows);
  return {
    fw,
    fh,
    ox: frame.cutX,
    oy: frame.cutY,
    solid,
    mid,
    sinkEnd,
    sheet,
  };
}

function paintLine(
  gfx: Phaser.GameObjects.Graphics,
  box: Measure,
  left: number,
  y: number,
  dw: number,
  sy: number,
  alpha: number,
): void {
  const sheet = box.sheet;
  if (!sheet) {
    return;
  }
  const look = rowLook(sy, box);
  const rowAlpha = look.alpha * alpha;
  if (rowAlpha <= 0.02) {
    return;
  }
  let runX = 0;
  let runW = 0;
  let runColor = 0;
  const flush = (): void => {
    if (runW <= 0) {
      return;
    }
    gfx.fillStyle(runColor, rowAlpha);
    gfx.fillRect(runX, y, runW, 1);
    runW = 0;
  };
  for (let dx = 0; dx < dw; dx += 1) {
    const sx = Math.min(box.fw - 1, Math.floor((dx * box.fw) / dw));
    const raw = inkAt(sheet, box.ox, box.oy, sx, sy);
    if (raw === null) {
      flush();
      continue;
    }
    const color =
      look.wet > 0
        ? lerpColor(raw, palette.seaDeep, 0.22 + 0.45 * look.wet)
        : raw;
    const px = left + dx;
    if (runW > 0 && color === runColor && px === runX + runW) {
      runW += 1;
    } else {
      flush();
      runX = px;
      runW = 1;
      runColor = color;
    }
  }
  flush();
}

function paintFoam(
  gfx: Phaser.GameObjects.Graphics,
  box: Measure,
  left: number,
  y: number,
  dw: number,
  sy: number,
  alpha: number,
): void {
  const sheet = box.sheet;
  if (!sheet) {
    return;
  }
  const foamAlpha = 0.92 * alpha;
  for (let dx = 0; dx < dw; dx += 1) {
    const sx = Math.min(box.fw - 1, Math.floor((dx * box.fw) / dw));
    if (inkAt(sheet, box.ox, box.oy, sx, sy) === null) {
      continue;
    }
    if (hash(sx, sy) % 2 !== 0) {
      continue;
    }
    const color =
      hash(sx, sy + 3) % 4 === 0 ? palette.seaLite : palette.creamLite;
    gfx.fillStyle(color, foamAlpha);
    gfx.fillRect(left + dx, y, 1, 1);
  }
}

/** 0 у последней плотной строки, 1 у самой кромки. Ниже — уже вода. */
function rowLook(sy: number, box: Measure): { alpha: number; wet: number } {
  if (sy < box.mid) {
    const span = Math.max(1, box.mid - (box.solid - 1));
    const t = Math.max(0, sy - (box.solid - 1)) / span;
    return { alpha: 1 - 0.62 * t, wet: 0 };
  }
  const span = Math.max(1, box.sinkEnd - box.mid);
  const t = (sy - box.mid) / span;
  return { alpha: 0.36 * (1 - t), wet: t };
}

function opaqueRows(
  sheet: Sheet,
  ox: number,
  oy: number,
  fw: number,
  fh: number,
): { y0: number; y1: number } | null {
  let y0 = fh;
  let y1 = -1;
  for (let y = 0; y < fh; y += 1) {
    for (let x = 0; x < fw; x += 1) {
      if (inkAt(sheet, ox, oy, x, y) === null) {
        continue;
      }
      if (y < y0) {
        y0 = y;
      }
      y1 = y;
      break;
    }
  }
  if (y1 < y0) {
    return null;
  }
  return { y0, y1 };
}

function inkAt(
  sheet: Sheet,
  ox: number,
  oy: number,
  x: number,
  y: number,
): number | null {
  const i = ((oy + y) * sheet.w + ox + x) * 4;
  if ((sheet.data[i + 3] ?? 0) < 128) {
    return null;
  }
  return (
    ((sheet.data[i] ?? 0) << 16) |
    ((sheet.data[i + 1] ?? 0) << 8) |
    (sheet.data[i + 2] ?? 0)
  );
}

function sheetOf(sprite: Phaser.GameObjects.Sprite): Sheet | null {
  const source = sprite.frame?.source.image as CanvasImageSource | null;
  if (!source) {
    return null;
  }
  const size = sourceSize(source);
  if (!size || size.w < 1 || size.h < 1) {
    return null;
  }
  const key = sprite.texture.key;
  if (
    cached &&
    cached.key === key &&
    cached.w === size.w &&
    cached.h === size.h
  ) {
    return cached;
  }
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  cached = {
    key,
    w: size.w,
    h: size.h,
    data: ctx.getImageData(0, 0, size.w, size.h).data,
  };
  return cached;
}

function sourceSize(
  source: CanvasImageSource,
): { w: number; h: number } | null {
  if (source instanceof HTMLImageElement) {
    return { w: source.naturalWidth, h: source.naturalHeight };
  }
  if (source instanceof HTMLCanvasElement || source instanceof ImageBitmap) {
    return { w: source.width, h: source.height };
  }
  return null;
}
