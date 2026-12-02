import Phaser from 'phaser';
import { stampBuildingSheetAtFoot } from './buildingSheetStamp';
import { Pix } from './pix';

/**
 * Левый ангар 1-3, PixelLab (вид east). Файл: hangar-front.png.
 */
export const hangarFrontIntactAsset = {
  key: 'hangar-front-intact',
  url: 'assets/hangar-front.png',
} as const;

type Sheet = {
  pix: Pix;
};

let sheet: Sheet | null = null;

export function captureHangarFrontSheet(scene: Phaser.Scene): void {
  if (sheet) {
    return;
  }
  sheet = readSheet(scene, hangarFrontIntactAsset.key);
}

export function hangarFrontSheetReady(): boolean {
  return sheet !== null;
}

/** Лист под марк w×h, подошва bbox внизу холста. */
export function stampHangarFrontSheet(w: number, h: number): Pix | null {
  if (!sheet) {
    return null;
  }
  return stampBuildingSheetAtFoot(sheet.pix, w, h, false);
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
