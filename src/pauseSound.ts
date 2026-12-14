import type Phaser from 'phaser';
import { bossThemeClips, stageThemeClips } from './constants';

const themeKeys = new Set<string>([
  ...stageThemeClips.map((clip) => clip.key),
  ...bossThemeClips.map((clip) => clip.key),
]);

/**
 * Пауза боя держит музыку и эффекты.
 * Пока она висит, новая петля тоже встаёт, а не играет поверх меню.
 */
let held = false;

export function pauseSoundHeld(): boolean {
  return held;
}

/** Заморозить или вернуть музыку и эффекты вместе с паузой. */
export function holdPauseSound(scene: Phaser.Scene, paused: boolean): void {
  held = paused;
  if (paused) {
    scene.sound.pauseAll();
    return;
  }
  scene.sound.resumeAll();
}

/**
 * Кадр закрылся, пока пауза ещё висела.
 * Эффект не доигрывает на следующей картинке.
 * Тема остаётся: новый кадр снимет паузу сам.
 */
export function releasePausedEffects(scene: Phaser.Scene): void {
  if (!held) {
    return;
  }
  const sound = scene.sound as Phaser.Sound.BaseSoundManager;
  for (const clip of sound.getAll()) {
    if (!clip.isPaused || themeKeys.has(clip.key)) {
      continue;
    }
    clip.stop();
  }
}
