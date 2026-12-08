import Phaser from 'phaser';
import { stampBuildingSheetAtFoot } from './buildingSheetStamp';
import { Pix } from './pix';
import { textureToPix } from './sheetPix';

/**
 * Левый ангар 1-3, PixelLab (вид east). Файл: hangar-front.png.
 */
export const hangarFrontIntactAsset = {
  key: 'hangar-front-intact',
  url: 'assets/hangar-front.png',
} as const;

let sheet: Pix | null = null;

export function captureHangarFrontSheet(scene: Phaser.Scene): void {
  if (sheet) {
    return;
  }
  sheet = textureToPix(scene, hangarFrontIntactAsset.key);
}

export function hangarFrontSheetReady(): boolean {
  return sheet !== null;
}

/** Лист под марк w×h, подошва bbox внизу холста. */
export function stampHangarFrontSheet(w: number, h: number): Pix | null {
  if (!sheet) {
    return null;
  }
  return stampBuildingSheetAtFoot(sheet, w, h, false);
}
