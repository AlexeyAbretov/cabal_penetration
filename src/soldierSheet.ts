import Phaser from 'phaser';
import { rollMove } from './constants';

/** Сетка tools/pack_soldier.py. У всех поз опора (24, 56). */
export const soldierSheet = {
  key: 'soldier',
  url: 'assets/soldier.png',
  frameWidth: 48,
  frameHeight: 56,
  standHeight: 54,
  legacyHeight: 43,
  columns: 8,
  rows: 8,
} as const;

/**
 * Длина ролика равна окну переката: кувырок на листе кончается вместе с
 * неуязвимостью.
 */
function rollRate(frames: number, durationMs: number): number {
  return (frames * 1000) / durationMs;
}

/**
 * Слева направо с нулевой колонки. Влево игра зеркалит шаг, бег и перекат.
 * repeat -1 крутится, 0 играется один раз с начала кувырка.
 */
export const soldierClips = {
  stand: { anim: 'stand', row: 0, frames: 4, frameRate: 5, repeat: -1 },
  kneel: { anim: 'kneel', row: 1, frames: 4, frameRate: 5, repeat: -1 },
  walk: { anim: 'walk', row: 2, frames: 8, frameRate: 12, repeat: -1 },
  run: { anim: 'run', row: 3, frames: 8, frameRate: 18, repeat: -1 },
  rollShort: {
    anim: 'roll-short',
    row: 4,
    frames: 6,
    frameRate: rollRate(6, rollMove.short.durationMs),
    repeat: 0,
  },
} as const;

/**
 * Кадр шага, который держится, пока очередь смотрит вбок.
 * Ряд нарисован вправо. Влево игра зеркалит его, как обычный шаг.
 * Ряды 6 и 7 листа пустые: веер рисует код, не клетка.
 */
export const aimSideFrame = soldierClips.walk.row * soldierSheet.columns + 2;

/**
 * Координаты на листе от опоры ступней. Вбок ствол продолжает правую
 * руку шага либо левый край оружия на колене. Прямой ствол за шлемом.
 * На ходу и в перекате оружие выключено.
 */
export function weaponAnchors(frame: number, side: -1 | 0 | 1) {
  const index = frame % soldierSheet.columns;
  const knee =
    Math.floor(frame / soldierSheet.columns) === soldierClips.kneel.row;
  if (side === 0) {
    const x = knee ? (index < 2 ? 1 : -1) : [3, 1, -1, 1][index];
    return { grip: { x, y: -30 }, muzzle: { x, y: knee ? -60 : -58 } };
  }
  if (knee) {
    const reach = index < 2 ? 20 : 22;
    return {
      grip: { x: side * (reach - 10), y: -33 },
      muzzle: { x: side * (reach + 4), y: -39 },
    };
  }
  return { grip: { x: side * 10, y: -27 }, muzzle: { x: side * 23, y: -34 } };
}

export type SoldierClipName = keyof typeof soldierClips;

export function soldierAnimKey(name: SoldierClipName): string {
  return `${soldierSheet.key}-${soldierClips[name].anim}`;
}

export function registerSoldierAnims(scene: Phaser.Scene): void {
  for (const name of Object.keys(soldierClips) as SoldierClipName[]) {
    const clip = soldierClips[name];
    const key = soldierAnimKey(name);
    if (scene.anims.exists(key)) {
      continue;
    }
    const start = clip.row * soldierSheet.columns;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(soldierSheet.key, {
        start,
        end: start + clip.frames - 1,
      }),
      frameRate: clip.frameRate,
      repeat: clip.repeat,
    });
  }
}

/**
 * Лист целиком: 8×8 кадров. Обрезанный или другой размер подмену не включает.
 */
export function soldierSheetReady(scene: Phaser.Scene): boolean {
  if (!scene.textures.exists(soldierSheet.key)) {
    return false;
  }
  const source = scene.textures.get(soldierSheet.key).getSourceImage();
  return (
    source.width === soldierSheet.frameWidth * soldierSheet.columns &&
    source.height === soldierSheet.frameHeight * soldierSheet.rows
  );
}
