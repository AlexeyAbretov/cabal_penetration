import Phaser from 'phaser';
import { stampBuildingSheetAtFoot } from './buildingSheetStamp';
import { Pix } from './pix';
import { opaqueBox, textureToPix } from './sheetPix';

/**
 * Целая арка с PixelLab (Pro Flash). Трещины и руины — код.
 * Файл: public/assets/arch.png, прозрачный фон.
 */
export const archIntactAsset = {
  key: 'arch-intact',
  url: 'assets/arch.png',
} as const;

type Sheet = {
  pix: Pix;
};

let sheet: Sheet | null = null;

export function captureArchSheet(scene: Phaser.Scene): void {
  if (sheet) {
    return;
  }
  sheet = readSheet(scene, archIntactAsset.key);
}

/** Есть ли загруженный лист. */
export function archSheetReady(): boolean {
  return sheet !== null;
}

/** Масштаб листа в w×h, подошва по нижнему ряду. Без трещин. */
export function stampArchSheet(w: number, h: number): Pix | null {
  if (!sheet) {
    return null;
  }
  return stampBuildingSheetAtFoot(sheet.pix, w, h, false);
}

function readSheet(scene: Phaser.Scene, key: string): Sheet | null {
  const pix = textureToPix(scene, key);
  if (!pix || !opaqueBox(pix)) {
    return null;
  }
  return { pix };
}
