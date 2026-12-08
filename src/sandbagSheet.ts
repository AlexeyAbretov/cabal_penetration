import Phaser from 'phaser';
import { sandbag } from './constants';
import { loadBreakSheet, registerBreakAnim } from './breakSheetLoad';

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
  loadBreakSheet(
    scene,
    sandbagIdleKey(),
    sandbagSheet.idle,
    sandbagFrameKey,
    sandbagSheet.frames,
    sandbagRuinKey,
    sandbagSheet.ruins,
  );
}

export function registerSandbagAnim(scene: Phaser.Scene): void {
  registerBreakAnim(
    scene,
    sandbagBreakKey(),
    sandbagFrameKey,
    sandbag.frames,
    sandbag.frameRate,
  );
}
