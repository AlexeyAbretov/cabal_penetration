import Phaser from 'phaser';
import type { BungalowFacing, BungalowLook } from '../types';
import { stampBuildingSheetAtFoot } from './buildingSheetStamp';
import { scarLikeHangar } from './buildings';
import { Pix } from './pix';
import { opaqueBox, textureToPix } from './sheetPix';

/**
 * Три листа PixelLab, в каждом четыре облика сеткой 2×2.
 * Клетка 128×80, фон прозрачный.
 * front — bungalow-front.png, right — bungalow-right.png,
 * left — bungalow-left.png.
 */
export const bungalowAssets = {
  front: { key: 'bungalow-front', url: 'assets/bungalow-front.png' },
  right: { key: 'bungalow-right', url: 'assets/bungalow-right.png' },
  left: { key: 'bungalow-left', url: 'assets/bungalow-left.png' },
} as const satisfies Record<
  BungalowFacing,
  { readonly key: string; readonly url: string }
>;

const facings: readonly BungalowFacing[] = ['front', 'right', 'left'];

const sheets: Partial<Record<BungalowFacing, Pix>> = {};

export function captureBungalowSheets(scene: Phaser.Scene): void {
  for (const facing of facings) {
    if (sheets[facing]) {
      continue;
    }
    const pix = textureToPix(scene, bungalowAssets[facing].key);
    if (pix && opaqueBox(pix)) {
      sheets[facing] = pix;
    }
  }
}

/** Лист клетки под марк w×h. Стадии 1–3 — трещины ангара. */
export function drawBungalow(
  w: number,
  h: number,
  facing: BungalowFacing,
  look: BungalowLook,
  stage = 0,
): Pix | null {
  const sheet = sheets[facing];
  if (!sheet) {
    return null;
  }
  const cell = cropLook(sheet, look);
  const pix = stampBuildingSheetAtFoot(cell, w, h, false);
  if (!pix) {
    return null;
  }
  scarLikeHangar(pix, stage);
  return pix;
}

function cropLook(sheet: Pix, look: BungalowLook): Pix {
  const cellW = Math.floor(sheet.w / 2);
  const cellH = Math.floor(sheet.h / 2);
  const col = look % 2;
  const row = Math.floor(look / 2);
  const x0 = col * cellW;
  const y0 = row * cellH;
  const pix = new Pix(cellW, cellH);
  const rowBytes = cellW * 4;
  for (let y = 0; y < cellH; y += 1) {
    const from = ((y0 + y) * sheet.w + x0) * 4;
    pix.data.set(sheet.data.subarray(from, from + rowBytes), y * rowBytes);
  }
  return pix;
}
