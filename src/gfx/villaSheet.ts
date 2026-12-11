import Phaser from 'phaser';
import { Pix } from './pix';
import { opaqueBox, textureToPix } from './sheetPix';

/**
 * Дальняя вилла 2-3. Верхний правый кадр листа PixelLab.
 * Файл: public/assets/villa.png, прозрачный фон.
 * В землю врисовывается целиком и не ломается.
 */
export const villaAsset = {
  key: 'villa',
  url: 'assets/villa.png',
} as const;

let sheet: Pix | null = null;

export function captureVillaSheet(scene: Phaser.Scene): void {
  if (sheet) {
    return;
  }
  const pix = textureToPix(scene, villaAsset.key);
  if (!pix || !opaqueBox(pix)) {
    return;
  }
  sheet = pix;
}

/** Захваченный кадр. Нет листа — пусто. */
export function villaSheetPix(): Pix | null {
  return sheet;
}
