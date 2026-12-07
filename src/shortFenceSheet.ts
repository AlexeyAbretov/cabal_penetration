import Phaser from 'phaser';
import { shortFence } from './constants';

/**
 * Короткий кирпич. Кадр 96×32, ролик в animation.
 * На переднюю стену не ставится.
 * Пути буквальные: сборка одного HTML ищет строку в кавычках
 * и подменяет её на data:.
 */
const shortSheet = {
  idle: 'assets/fence/short/fence-short.png',
  frames: [
    'assets/fence/short/animation/frame_000.png',
    'assets/fence/short/animation/frame_001.png',
    'assets/fence/short/animation/frame_002.png',
    'assets/fence/short/animation/frame_003.png',
    'assets/fence/short/animation/frame_004.png',
    'assets/fence/short/animation/frame_005.png',
    'assets/fence/short/animation/frame_006.png',
    'assets/fence/short/animation/frame_007.png',
    'assets/fence/short/animation/frame_008.png',
  ],
  ruins: ['assets/fence/short/ruin_000.png', 'assets/fence/short/ruin_001.png'],
} as const;

/** Две раскладки кучи, соседние секции чередуют их. */
export const ruinVariants = 2;

export function shortFenceIdleKey(): string {
  return 'fence-short';
}

export function shortFenceFrameKey(index: number): string {
  return `fence-short-${index}`;
}

export function shortFenceBreakKey(): string {
  return 'fence-short-break';
}

export function shortFenceRuinKey(variant: number): string {
  return `fence-short-ruin-${variant}`;
}

export function loadShortFence(scene: Phaser.Scene): void {
  const idle = shortFenceIdleKey();
  if (!scene.textures.exists(idle)) {
    scene.load.image(idle, shortSheet.idle);
  }
  for (let index = 0; index < shortFence.frames; index += 1) {
    const key = shortFenceFrameKey(index);
    if (!scene.textures.exists(key)) {
      scene.load.image(key, shortSheet.frames[index]);
    }
  }
  for (let index = 0; index < ruinVariants; index += 1) {
    const key = shortFenceRuinKey(index);
    if (!scene.textures.exists(key)) {
      scene.load.image(key, shortSheet.ruins[index]);
    }
  }
}

export function registerShortFenceAnim(scene: Phaser.Scene): void {
  const key = shortFenceBreakKey();
  if (scene.anims.exists(key)) {
    return;
  }
  scene.anims.create({
    key,
    frames: Array.from({ length: shortFence.frames }, (_, index) => ({
      key: shortFenceFrameKey(index),
    })),
    frameRate: shortFence.frameRate,
    repeat: 0,
  });
}
