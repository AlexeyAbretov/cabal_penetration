import Phaser from 'phaser';
import { stampBuildingSheetAtFoot } from './buildingSheetStamp';
import { Pix } from './pix';

/**
 * Правый угловой ангар 1-3, PixelLab Pro Flash.
 * Файл: public/assets/hangar-corner.png, прозрачный фон.
 */
export const hangarCornerIntactAsset = {
  key: 'hangar-corner-intact',
  url: 'assets/hangar-corner.png',
} as const;

type Sheet = {
  pix: Pix;
};

let sheet: Sheet | null = null;

export function captureHangarCornerSheet(scene: Phaser.Scene): void {
  if (sheet) {
    return;
  }
  sheet = readSheet(scene, hangarCornerIntactAsset.key);
}

export function hangarCornerSheetReady(): boolean {
  return sheet !== null;
}

/** Лист под марк w×h, зеркало по вертикали, подошва bbox внизу холста. */
export function stampHangarCornerSheet(w: number, h: number): Pix | null {
  if (!sheet) {
    return null;
  }
  return stampBuildingSheetAtFoot(sheet.pix, w, h, true);
}

function readSheet(scene: Phaser.Scene, key: string): Sheet | null {
  if (!scene.textures.exists(key)) {
    return null;
  }
  const source = scene.textures.get(key).getSourceImage();
  if (
    !(source instanceof HTMLImageElement) &&
    !(source instanceof HTMLCanvasElement)
  ) {
    return null;
  }
  const w =
    source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const h =
    source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (w < 1 || h < 1) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  const pix = new Pix(w, h);
  pix.data.set(ctx.getImageData(0, 0, w, h).data);
  return { pix };
}
