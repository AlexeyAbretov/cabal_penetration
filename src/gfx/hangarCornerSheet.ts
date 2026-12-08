import Phaser from 'phaser';
import { stampBuildingSheetAtFoot } from './buildingSheetStamp';
import { Pix } from './pix';
import { textureToPix } from './sheetPix';

/**
 * Правый угловой ангар 1-3, PixelLab Pro Flash.
 * Файл: public/assets/hangar-corner.png, прозрачный фон.
 */
export const hangarCornerIntactAsset = {
  key: 'hangar-corner-intact',
  url: 'assets/hangar-corner.png',
} as const;

let sheet: Pix | null = null;

export function captureHangarCornerSheet(scene: Phaser.Scene): void {
  if (sheet) {
    return;
  }
  sheet = textureToPix(scene, hangarCornerIntactAsset.key);
}

export function hangarCornerSheetReady(): boolean {
  return sheet !== null;
}

/** Лист под марк w×h, зеркало по вертикали, подошва bbox внизу холста. */
export function stampHangarCornerSheet(w: number, h: number): Pix | null {
  if (!sheet) {
    return null;
  }
  return stampBuildingSheetAtFoot(sheet, w, h, true);
}
