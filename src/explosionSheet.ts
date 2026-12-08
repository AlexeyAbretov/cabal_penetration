import Phaser from 'phaser';
import { grenadeBlast } from './constants';

/**
 * Старый разрыв: десять кадров 96×96, прозрачный фон.
 * Круг на пике вписан в квадрат 72×72 по центру кадра,
 * от центра до края рисунка 36 пикселей. Пустые поля кадра в радиус не входят.
 * Два пустых кадра в конце ролика не кладём.
 */
export const explosionSheet = {
  key: 'explosion',
  url: 'assets/explosion.png',
  frameWidth: 96,
  frameHeight: 96,
  frames: 10,
  frameMs: 70,
  inkRadius: 36,
  originX: 0.5,
  originY: 0.5,
  scale: 1,
} as const;

/**
 * Вспышка с земли. 32 кадра 224×216, сетка 8×4, прозрачный фон.
 * Точка падения — центр ударного кольца (112, 172), не центр кадра: дым уходит
 * вверх.
 * inkRadius — половина ширины этого кольца. На экране край садится
 * на тот же радиус, что у старого круга.
 */
export const groundBlastSheet = {
  key: 'explosion-ground',
  url: 'assets/ground-blast.png',
  frameWidth: 224,
  frameHeight: 216,
  frames: 32,
  frameMs: 25,
  inkRadius: 82,
  originX: 112 / 224,
  originY: 172 / 216,
  scale: explosionSheet.inkRadius / 82,
} as const;

/**
 * Фонтан, когда граната падает в море или пруд.
 * Девять кадров 106×167. Пустые кадры гифки в начале и конце не кладём.
 * Кольцо воды — середина кадра, ряд 78. Это точка падения.
 */
export const waterBlastSheet = {
  key: 'explosion-water',
  url: 'assets/water-blast.png',
  frameWidth: 106,
  frameHeight: 167,
  frames: 9,
  frameMs: 50,
  inkRadius: 45,
  originX: 0.5,
  originY: 78 / 167,
  scale: 0.5,
} as const;

export type BlastSheet =
  typeof explosionSheet | typeof groundBlastSheet | typeof waterBlastSheet;

function groundLandBlastSheet(): BlastSheet {
  return grenadeBlast === 'ground' ? groundBlastSheet : explosionSheet;
}

function skyLandBlastSheet(): BlastSheet {
  return grenadeBlast === 'ground' ? explosionSheet : groundBlastSheet;
}

/** Лист разрыва на поле и у остальных объектов. Какой — решает grenadeBlast. */
export function blastSheet(): BlastSheet {
  return groundLandBlastSheet();
}

/**
 * Голая земля — как blastSheet(). Небо, здания, техника, деревья — второй
 * лист.
 */
export function grenadeLandBlastSheet(openGround: boolean): BlastSheet {
  if (openGround) {
    return groundLandBlastSheet();
  }
  return skyLandBlastSheet();
}

export function loadExplosion(scene: Phaser.Scene): void {
  for (const sheet of [explosionSheet, groundBlastSheet, waterBlastSheet]) {
    if (scene.textures.exists(sheet.key)) {
      continue;
    }
    scene.load.spritesheet(sheet.key, sheet.url, {
      frameWidth: sheet.frameWidth,
      frameHeight: sheet.frameHeight,
    });
  }
}
