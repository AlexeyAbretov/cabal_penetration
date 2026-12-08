import Phaser from 'phaser';
import { shortFence } from './constants';
import { loadBreakSheet, registerBreakAnim } from './breakSheetLoad';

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
  loadBreakSheet(
    scene,
    shortFenceIdleKey(),
    shortSheet.idle,
    shortFenceFrameKey,
    shortSheet.frames,
    shortFenceRuinKey,
    shortSheet.ruins,
  );
}

export function registerShortFenceAnim(scene: Phaser.Scene): void {
  registerBreakAnim(
    scene,
    shortFenceBreakKey(),
    shortFenceFrameKey,
    shortFence.frames,
    shortFence.frameRate,
  );
}
