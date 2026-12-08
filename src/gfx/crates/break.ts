import Phaser from 'phaser';
import type { CratePropKind } from '../../scenery';
import { crateMilitary, crateSupply } from './constants';
import { crateBreakKey, crateReady, type CrateLook } from './sheet';

/** Проп scenery → лист crateSheet (crate в игре — military). */
const crateLookByProp = {
  crate: 'military',
  supply: 'supply',
} as const satisfies Record<CratePropKind, CrateLook>;

function crateBreakMs(look: CrateLook): number {
  const spec = look === 'military' ? crateMilitary : crateSupply;
  return (spec.frames / spec.frameRate) * 1000 + 120;
}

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

/**
 * Ролик слома. Кучу после него рисует onDone, не каждый кадр draw.
 * onDone зовёт и без ролика, если листа ещё нет.
 */
export function playCrateBreak(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  look: CrateLook,
  paint: CrateBreakPaint,
  onDone: () => void,
): void {
  if (!crateReady(scene, look)) {
    paint.breaking = false;
    onDone();
    return;
  }
  const key = crateBreakKey(look);
  if (!scene.anims.exists(key)) {
    paint.breaking = false;
    onDone();
    return;
  }
  paint.breaking = true;
  sprite.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
  sprite.play(key);
  const finish = (): void => {
    if (!paint.breaking) {
      return;
    }
    paint.breaking = false;
    sprite.anims.stop();
    onDone();
  };
  sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, finish);
  scene.time.delayedCall(crateBreakMs(look), finish);
}
