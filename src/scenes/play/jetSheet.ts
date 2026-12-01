import Phaser from 'phaser';
import type { JetFace } from '../../types/jet';

/** Нос влево. Целый лист и остов. */
export const jetLeft = {
  key: 'jet-left',
  url: 'assets/jets/jet-left.png',
} as const;

export const jetLeftWreck = {
  key: 'jet-left-wreck',
  url: 'assets/jets/jet-left-wreck.png',
} as const;

/** Нос вправо. Целый лист и остов. */
export const jetRight = {
  key: 'jet-right',
  url: 'assets/jets/jet-right.png',
} as const;

export const jetRightWreck = {
  key: 'jet-right-wreck',
  url: 'assets/jets/jet-right-wreck.png',
} as const;

export function jetArt(face: JetFace): {
  whole: { readonly key: string };
  wreck: { readonly key: string };
} {
  if (face === 'left') return { whole: jetLeft, wreck: jetLeftWreck };
  return { whole: jetRight, wreck: jetRightWreck };
}

/** Оба направления: целый кадр и остов. */
export function loadJets(scene: Phaser.Scene): void {
  scene.load.image(jetLeft.key, jetLeft.url);
  scene.load.image(jetLeftWreck.key, jetLeftWreck.url);
  scene.load.image(jetRight.key, jetRight.url);
  scene.load.image(jetRightWreck.key, jetRightWreck.url);
}
