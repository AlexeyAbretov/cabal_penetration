import type Phaser from 'phaser';
import { frameInk, type FrameInk } from '../gfx/frameInk';
import { centerBox, type HitBox } from '../hit';
import {
  infantryLooks,
  infantrySheet,
  type InfantryLook,
} from '../infantrySheet';
import { palette } from '../palette';
import type { Pix } from './carve';
import { footOf, type Grunt } from './grunt';

export type SheetCache = {
  scene: Phaser.Scene;
  pixels: Map<number, ImageData>;
  /** Непрозрачный край клетки. Пустая кромка кадра в удар не входит. */
  ink: Map<string, FrameInk>;
};

export function lookOf(index: number): InfantryLook {
  return infantryLooks[index] ?? infantrySheet;
}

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
  const source = sheets.scene.textures
    .get(spec.key)
    .getSourceImage() as CanvasImageSource;
  const width = spec.frameWidth * spec.frames;
  const height = spec.frameHeight;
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
  sheets.pixels.set(index, data);
  return data;
}

/**
 * Прямоугольник непрозрачных пикселей текущей клетки. Пустая кромка кадра
 * удар не берёт.
 */
export function bodyBox(sheets: SheetCache, grunt: Grunt): HitBox {
  const pose = poseOf(grunt);
  const look = lookOf(grunt.look);
  const sheet = readSheet(sheets, grunt.look);
  const dh = look.frameHeight;
  const dw = look.frameWidth;
  const foot = footOf(grunt);
  const left = grunt.x - dw / 2;
  const top = foot - dh;
  const ink = sheet ? cellInk(sheets, sheet, grunt.look, pose.frame) : null;
  if (!ink) {
    return centerBox(grunt.x, grunt.y, grunt.w, grunt.h);
  }
  const fw = look.frameWidth;
  const x0 = pose.flip ? fw - 1 - ink.x1 : ink.x0;
  const x1 = pose.flip ? fw - 1 - ink.x0 : ink.x1;
  return {
    left: left + (x0 / fw) * dw,
    right: left + ((x1 + 1) / fw) * dw,
    top: top + (ink.y0 / look.frameHeight) * dh,
    bottom: top + ((ink.y1 + 1) / look.frameHeight) * dh,
  };
}

export function frameDots(
  sheet: ImageData,
  spec: InfantryLook,
  frame: number,
  flip: boolean,
  grunt: Grunt,
): Pix[] {
  const fw = spec.frameWidth;
  const fh = spec.frameHeight;
  const foot = Math.round(footOf(grunt));
  const left = Math.round(grunt.x - fw / 2);
  const top = foot - fh;
  const dots: Pix[] = [];
  for (let dy = 0; dy < fh; dy += 1) {
    for (let dx = 0; dx < fw; dx += 1) {
      const srcX = flip ? fw - 1 - dx : dx;
      const i = (dy * sheet.width + frame * fw + srcX) * 4;
      if ((sheet.data[i + 3] ?? 0) < 16) {
        continue;
      }
      const color =
        ((sheet.data[i] ?? 0) << 16) |
        ((sheet.data[i + 1] ?? 0) << 8) |
        (sheet.data[i + 2] ?? 0);
      dots.push({ x: left + dx, y: top + dy, color });
    }
  }
  return dots;
}

/** Нет листа — зелёный прямоугольник режется теми же долями. */
export function blockDots(grunt: Grunt): Pix[] {
  const spec = lookOf(grunt.look);
  const fw = spec.frameWidth;
  const fh = spec.frameHeight;
  const foot = Math.round(footOf(grunt));
  const left = Math.round(grunt.x - fw / 2);
  const top = foot - fh;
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
): FrameInk | null {
  const key = `${look}:${frame}`;
  const cached = sheets.ink.get(key);
  if (cached) {
    return cached;
  }
  const spec = lookOf(look);
  const fw = spec.frameWidth;
  const fh = spec.frameHeight;
  const origin = frame * fw;
  const box = frameInk(sheet.data, fw, fh, sheet.width, origin);
  if (!box) {
    return null;
  }
  sheets.ink.set(key, box);
  return box;
}
