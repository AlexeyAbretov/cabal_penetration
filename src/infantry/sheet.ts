import type Phaser from 'phaser';
import { pointHidden, type Cover } from '../cover';
import { frameInk, type FrameInk } from '../gfx/frameInk';
import { centerBox, type HitBox } from '../hit';
import {
  atlasHeight,
  atlasWidth,
  infantryCell,
  infantryLooks,
  infantrySheet,
  type InfantryLook,
} from '../infantrySheet';
import { palette } from '../palette';
import type { Pix } from './carve';
import type { Grunt } from './grunt';

type Camera = Phaser.Cameras.Scene2D.Camera;

export type SheetCache = {
  camera?: Camera;
  scene: Phaser.Scene;
  pixels: Map<number, ImageData>;
  /** Непрозрачный край клетки. Пустая кромка кадра в удар не входит. */
  ink: Map<string, FrameInk>;
};

export function lookOf(index: number): InfantryLook {
  return infantryLooks[index] ?? infantrySheet;
}

/** В Г+ один отсчёт — пиксель буфера. У обычной раскладки масштаб 1. */
export function placedCell(
  body: Pick<Grunt, 'x' | 'y' | 'h' | 'look'>,
  camera?: Camera,
) {
  const zx = camera?.zoomX ?? 1;
  const zy = camera?.zoomY ?? 1;
  const ox = camera
    ? camera.width * camera.originX * (1 - zx) - camera.scrollX * zx
    : 0;
  const oy = camera
    ? camera.height * camera.originY * (1 - zy) - camera.scrollY * zy
    : 0;
  const h = Math.max(1, Math.round(body.h * zy));
  // Выше родного размера берём ряд 1:1 без промежуточного увеличения.
  const native = lookOf(body.look).nativeHeight;
  const source = infantryCell(Math.min(h, native));
  const w = Math.max(1, Math.round((source.w * h) / source.h));
  const left = (Math.round(body.x * zx + ox - w / 2) - ox) / zx;
  const bottom = (Math.round((body.y + body.h / 2) * zy + oy) - oy) / zy;
  return {
    w,
    h,
    source,
    left,
    bottom,
    top: bottom - h / zy,
    stepX: 1 / zx,
    stepY: 1 / zy,
  };
}

type Cell = ReturnType<typeof placedCell>;

export function poseOf(grunt: Grunt): { frame: number; flip: boolean } {
  const spec = lookOf(grunt.look);
  if (grunt.phase === 'run') {
    return {
      frame: Math.floor(grunt.anim / 120) % spec.run,
      flip: grunt.heading < 0,
    };
  }
  return {
    frame: grunt.phase === 'burst' ? spec.fire : spec.aim,
    flip: false,
  };
}

export function readSheet(sheets: SheetCache, index: number): ImageData | null {
  const cached = sheets.pixels.get(index);
  if (cached) {
    return cached;
  }
  const spec = lookOf(index);
  if (!sheets.scene.textures.exists(spec.key)) {
    return null;
  }
  const source = sheets.scene.textures.get(spec.key).getSourceImage();
  const { width, height } = source;
  if (width !== atlasWidth || height !== atlasHeight) {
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
  ctx.drawImage(source as CanvasImageSource, 0, 0);
  const data = ctx.getImageData(0, 0, width, height);
  sheets.pixels.set(index, data);
  return data;
}

/**
 * Прямоугольник непрозрачных пикселей текущей клетки. Пустая кромка кадра
 * удар не берёт.
 */
export function bodyBox(sheets: SheetCache, grunt: Grunt): HitBox {
  const pose = poseOf(grunt);
  const sheet = readSheet(sheets, grunt.look);
  const cell = placedCell(grunt, sheets.camera);
  const ink = sheet
    ? cellInk(sheets, sheet, grunt.look, pose.frame, cell)
    : null;
  if (!ink) {
    return centerBox(grunt.x, grunt.y, grunt.w, grunt.h);
  }
  const { left, top, w, h, source, stepX, stepY } = cell;
  const x = (edge: number) => {
    const column = Math.ceil((edge * w) / source.w - 0.5);
    return left + (pose.flip ? w - column : column) * stepX;
  };
  const y = (edge: number) =>
    top + Math.ceil((edge * h) / source.h - 0.5) * stepY;
  return {
    left: x(pose.flip ? ink.x1 + 1 : ink.x0),
    right: x(pose.flip ? ink.x0 : ink.x1 + 1),
    top: y(ink.y0),
    bottom: y(ink.y1 + 1),
  };
}

/** Выборка по центру пикселя. Зеркалим уже выведенную сетку. */
export function cellPixel(
  sheet: ImageData,
  cell: Cell,
  frame: number,
  flip: boolean,
  dx: number,
  dy: number,
): number {
  const { source, w, h } = cell;
  const col = flip ? w - 1 - dx : dx;
  const sx = Math.floor(((col + 0.5) * source.w) / w);
  const sy = Math.floor(((dy + 0.5) * source.h) / h);
  return ((source.row + sy) * sheet.width + frame * source.w + sx) * 4;
}

/** Рисунок и попадание берут глубину и прозрачность в центре одного пикселя. */
export function pixelVisible(
  sheet: ImageData,
  offset: number,
  cell: Cell,
  dx: number,
  dy: number,
  covers: readonly Cover[],
): boolean {
  return (
    (sheet.data[offset + 3] ?? 0) >= 16 &&
    !pointHidden(
      cell.left + (dx + 0.5) * cell.stepX,
      cell.top + (dy + 0.5) * cell.stepY,
      cell.bottom,
      covers,
    )
  );
}

export function bodyMask(
  sheets: SheetCache,
  grunt: Grunt,
  covers: readonly Cover[],
) {
  const sheet = readSheet(sheets, grunt.look);
  if (!sheet) {
    // Без листа рисуется целый прямоугольник, если видна его середина.
    const box = centerBox(grunt.x, grunt.y, grunt.w, grunt.h);
    const visible = !pointHidden(grunt.x, grunt.y, box.bottom, covers);
    return {
      box,
      stepX: 1,
      stepY: 1,
      solid: (x: number, y: number) =>
        visible &&
        x >= box.left &&
        x < box.right &&
        y >= box.top &&
        y < box.bottom,
    };
  }
  const pose = poseOf(grunt);
  const cell = placedCell(grunt, sheets.camera);
  const { w, h, left, top, bottom, stepX, stepY } = cell;
  return {
    box: { left, top, right: left + w * stepX, bottom },
    stepX,
    stepY,
    solid(x: number, y: number) {
      const dx = Math.floor((x - left) / stepX);
      const dy = Math.floor((y - top) / stepY);
      if (dx < 0 || dy < 0 || dx >= w || dy >= h) {
        return false;
      }
      const i = cellPixel(sheet, cell, pose.frame, pose.flip, dx, dy);
      return pixelVisible(sheet, i, cell, dx, dy, covers);
    },
  };
}

export function anyVisible(
  mask: ReturnType<typeof bodyMask>,
  within?: (x: number, y: number) => boolean,
): boolean {
  const { left, right, top, bottom } = mask.box;
  const { stepX, stepY } = mask;
  for (let y = top + stepY / 2; y < bottom; y += stepY) {
    for (let x = left + stepX / 2; x < right; x += stepX) {
      if (mask.solid(x, y) && (!within || within(x, y))) {
        return true;
      }
    }
  }
  return false;
}

export function frameDots(
  sheet: ImageData,
  frame: number,
  flip: boolean,
  grunt: Grunt,
  camera?: Camera,
): Pix[] {
  // Физика кусков остаётся в клетках боя. Цвет берём из текущего ряда.
  const cell = placedCell(grunt, camera);
  const { left, top, bottom, stepX, stepY, w } = cell;
  const dots: Pix[] = [];
  for (let y = Math.round(top); y + 0.5 < bottom; y++) {
    const dy = Math.floor((y + 0.5 - top) / stepY);
    for (let x = Math.round(left); x + 0.5 < left + w * stepX; x++) {
      const dx = Math.floor((x + 0.5 - left) / stepX);
      const i = cellPixel(sheet, cell, frame, flip, dx, dy);
      if ((sheet.data[i + 3] ?? 0) < 16) {
        continue;
      }
      const color =
        ((sheet.data[i] ?? 0) << 16) |
        ((sheet.data[i + 1] ?? 0) << 8) |
        (sheet.data[i + 2] ?? 0);
      dots.push({ x, y, color });
    }
  }
  return dots;
}

/** Нет листа — зелёный прямоугольник режется теми же долями. */
export function blockDots(grunt: Grunt): Pix[] {
  const cell = placedCell(grunt);
  const { w: fw, h: fh, left, top } = cell;
  const bodyLeft = left + Math.round(fw * 0.28);
  const bodyRight = left + Math.round(fw * 0.72);
  const dots: Pix[] = [];
  for (
    let y = top + Math.round(fh * 0.08);
    y < top + Math.round(fh * 0.92);
    y += 1
  ) {
    const band = (y - top) / fh;
    const color =
      band < 0.28
        ? palette.ink
        : band > 0.66
          ? palette.enemyShade
          : palette.enemy;
    for (let x = bodyLeft; x < bodyRight; x += 1) {
      dots.push({ x, y, color });
    }
  }
  return dots;
}

function cellInk(
  sheets: SheetCache,
  sheet: ImageData,
  look: number,
  frame: number,
  { source: cell }: Cell,
): FrameInk | null {
  const key = `${look}:${frame}:${cell.h}`;
  const cached = sheets.ink.get(key);
  if (cached) {
    return cached;
  }
  const origin = cell.row * sheet.width + frame * cell.w;
  const box = frameInk(sheet.data, cell.w, cell.h, sheet.width, origin);
  if (!box) {
    return null;
  }
  sheets.ink.set(key, box);
  return box;
}
