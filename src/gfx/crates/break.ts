import Phaser from 'phaser';
import type { CratePropKind } from './constants';
import { crateBreakKey, crateReady, type CrateLook } from './sheet';

/** Проп scenery → лист crateSheet (crate в игре — military). */
const crateLookByProp = {
  crate: 'military',
  supply: 'supply',
} as const satisfies Record<CratePropKind, CrateLook>;

export function isCrateKind(kind: string): kind is CratePropKind {
  return kind in crateLookByProp;
}

export function crateLookOf(kind: CratePropKind): CrateLook {
  return crateLookByProp[kind];
}

export type CrateBreakPaint = {
  breaking: boolean;
  paintedW: number;
  paintedRuin: boolean;
};

/** Ролик слома. Кучу после него рисует paintCrateScrap, не текстура idle. */
export function playCrateBreak(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  look: CrateLook,
  paint: CrateBreakPaint,
): void {
  if (!crateReady(scene, look)) {
    return;
  }
  paint.breaking = true;
  paint.paintedW = 0;
  sprite.play(crateBreakKey(look));
  sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
    paint.breaking = false;
    sprite.anims.stop();
    paint.paintedW = 0;
    paint.paintedRuin = false;
  });
}
