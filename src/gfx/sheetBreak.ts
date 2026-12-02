import Phaser from 'phaser';
import type { Rect } from '../layout';

/** Доля поля в момент слома. */
export function fieldBonusAt(
  field: Rect | undefined,
  spotX: number,
  spotY: number,
  fallbackX: number,
  fallbackY: number,
): { rx: number; ry: number } {
  if (!field) {
    return { rx: fallbackX, ry: fallbackY };
  }
  return {
    rx: (spotX - field.x) / Math.max(1, field.width),
    ry: (spotY - field.y) / Math.max(1, field.height),
  };
}

/**
 * Несколько спрайтов одним роликом. Кучи — по ruinOf.
 * Кирпич на траве: секции прогона ломаются вместе.
 */
export function playSheetBreakLead(
  sprites: readonly Phaser.GameObjects.Sprite[],
  breakKey: string,
  ruinOf: (index: number) => string,
  onRuin: () => void,
): void {
  for (const sprite of sprites) {
    sprite.play(breakKey);
  }
  const lead = sprites[0];
  if (!lead) {
    return;
  }
  lead.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
    sprites.forEach((sprite, index) => {
      sprite.anims.stop();
      sprite.setTexture(ruinOf(index));
      sprite.setVisible(true);
    });
    onRuin();
  });
}

/** Ролик слома, затем кадр кучи. У короткого кирпича и мешков одинаково. */
export function playSheetBreak(
  sprite: Phaser.GameObjects.Sprite,
  breakKey: string,
  ruinKey: string,
  onRuin: () => void,
): void {
  sprite.play(breakKey);
  sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
    sprite.anims.stop();
    sprite.setTexture(ruinKey);
    sprite.setVisible(true);
    onRuin();
  });
}

export {
  noteGoneRow,
  recallGoneRow,
  stepGoneFlash,
  type GoneRowUnit,
} from './sheetBreak/goneRow';
export {
  noteHpAlive,
  recallHpAlive,
  type HpAliveUnit,
} from './sheetBreak/hpRow';
