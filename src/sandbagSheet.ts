import Phaser from 'phaser';
import { sandbag } from './constants';

/**
 * Мешки. Кадр 96×32, ролик в animation.
 * На переднюю стену не ставится.
 * Пути буквальные: сборка одного HTML ищет строку в кавычках
 * и подменяет её на data:.
 */
const sandbagSheet = {
  idle: 'assets/fence/sandbag/fence-sandbag.png',
  frames: [
    'assets/fence/sandbag/animation/frame_000.png',
    'assets/fence/sandbag/animation/frame_001.png',
    'assets/fence/sandbag/animation/frame_002.png',
    'assets/fence/sandbag/animation/frame_003.png',
    'assets/fence/sandbag/animation/frame_004.png',
    'assets/fence/sandbag/animation/frame_005.png',
    'assets/fence/sandbag/animation/frame_006.png',
    'assets/fence/sandbag/animation/frame_007.png',
    'assets/fence/sandbag/animation/frame_008.png',
  ],
  ruins: [
    'assets/fence/sandbag/ruin_000.png',
    'assets/fence/sandbag/ruin_001.png',
  ],
} as const;

/** Две раскладки кучи, соседние секции чередуют их. */
export const ruinVariants = 2;

export function sandbagIdleKey(): string {
  return 'fence-sandbag';
}

export function sandbagFrameKey(index: number): string {
  return `fence-sandbag-${index}`;
}

export function sandbagBreakKey(): string {
  return 'fence-sandbag-break';
}

export function sandbagRuinKey(variant: number): string {
  return `fence-sandbag-ruin-${variant}`;
}

export function loadSandbag(scene: Phaser.Scene): void {
  const idle = sandbagIdleKey();
  if (!scene.textures.exists(idle)) {
    scene.load.image(idle, sandbagSheet.idle);
  }
  for (let index = 0; index < sandbag.frames; index += 1) {
    const key = sandbagFrameKey(index);
    if (!scene.textures.exists(key)) {
      scene.load.image(key, sandbagSheet.frames[index]);
    }
  }
  for (let index = 0; index < ruinVariants; index += 1) {
    const key = sandbagRuinKey(index);
    if (!scene.textures.exists(key)) {
      scene.load.image(key, sandbagSheet.ruins[index]);
    }
  }
}

export function registerSandbagAnim(scene: Phaser.Scene): void {
  const key = sandbagBreakKey();
  if (scene.anims.exists(key)) {
    return;
  }
  scene.anims.create({
    key,
    frames: Array.from({ length: sandbag.frames }, (_, index) => ({
      key: sandbagFrameKey(index),
    })),
    frameRate: sandbag.frameRate,
    repeat: 0,
  });
}
