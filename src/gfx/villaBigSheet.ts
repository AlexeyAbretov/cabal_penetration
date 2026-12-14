import Phaser from 'phaser';
import { belowHorizon, fitScale, type Rect } from '../layout';
import { stampBuildingSheetAtFoot } from './buildingSheetStamp';
import { scarLikeHangar } from './buildings';
import { Pix } from './pix';
import { opaqueBox, textureToPix } from './sheetPix';

/**
 * Вилла 2-4. Лист public/assets/villa_big.png, фон прозрачный.
 * На поле — пиксели листа, глубина их не уменьшает.
 * Узкое окно сжимает лист вместе со сценой.
 * Если от верха кадра до подошвы меньше листа, лист ужимается в эту полосу.
 */
export const villaBigAsset = {
  key: 'villa-big',
  url: 'assets/villa_big.png',
} as const;

let sheet: Pix | null = null;

export function captureVillaBigSheet(scene: Phaser.Scene): void {
  if (sheet) {
    return;
  }
  const pix = textureToPix(scene, villaBigAsset.key);
  if (pix && opaqueBox(pix)) {
    sheet = pix;
  }
}

/**
 * Размер на этом поле. Нет листа — пусто.
 * feet — доля подошвы, та же, что у марки.
 */
export function villaBigBox(
  field: Rect,
  feet: number,
): { w: number; h: number } | null {
  if (!sheet) {
    return null;
  }
  const box = opaqueBox(sheet);
  if (!box) {
    return null;
  }
  const fit = fitScale(field);
  let w = Math.max(2, Math.round(box.w * fit));
  let h = Math.max(2, Math.round(box.h * fit));
  const slot = Math.round(field.y + belowHorizon(feet, field));
  if (slot >= 2 && slot < h) {
    w = Math.max(2, Math.round((box.w * slot) / box.h));
    h = slot;
  }
  return { w, h };
}

/** Лист под w×h. Стадии 1–3 — трещины, как у бунгало. */
export function drawVillaBig(w: number, h: number, stage = 0): Pix | null {
  if (!sheet) {
    return null;
  }
  const pix = stampBuildingSheetAtFoot(sheet, w, h, false);
  if (!pix) {
    return null;
  }
  scarLikeHangar(pix, stage);
  return pix;
}
