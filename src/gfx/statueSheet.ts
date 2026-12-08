import Phaser from 'phaser';
import type { StatueVariant } from '../types';
import { stampBuildingSheetAtFoot } from './buildingSheetStamp';
import { Pix } from './pix';
import { opaqueBox, textureToPix } from './sheetPix';

/**
 * Целые статуи: fox, goat, crane. Трещины и руина — код.
 * Файлы: public/assets/statue-*.png, прозрачный фон.
 */
export const statueAssets = {
  fox: { key: 'statue-fox-intact', url: 'assets/statue-fox.png' },
  goat: { key: 'statue-goat-intact', url: 'assets/statue-goat.png' },
  crane: { key: 'statue-crane-intact', url: 'assets/statue-crane.png' },
} as const satisfies Record<
  StatueVariant,
  { readonly key: string; readonly url: string }
>;

type Sheet = {
  pix: Pix;
};

const sheets: Partial<Record<StatueVariant, Sheet>> = {};

export function captureStatueSheets(scene: Phaser.Scene): void {
  for (const variant of Object.keys(statueAssets) as StatueVariant[]) {
    if (sheets[variant]) {
      continue;
    }
    const asset = statueAssets[variant];
    const row = readSheet(scene, asset.key);
    if (row) {
      sheets[variant] = row;
    }
  }
}

/** Масштаб листа в w×h, подошва по нижнему ряду. Без трещин. */
export function stampStatueSheet(
  w: number,
  h: number,
  variant: StatueVariant,
): Pix | null {
  const sheet = sheets[variant];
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
