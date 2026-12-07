/**
 * Одна петля винтов на всех, кто в небе: босс и обычный вертолёт.
 * Второй держатель не поднимает вторую запись.
 */
import type Phaser from 'phaser';
import { heliRotor } from '../constants';
import { pauseSoundHeld } from '../pauseSound';
import { effectLoudness } from '../soundVolume';

let clip: Phaser.Sound.BaseSound | null = null;
let depth = 0;

/** Держать петлю, пока эта машина в небе. Пара к releaseHeliRotor. */
export function holdHeliRotor(scene: Phaser.Scene): boolean {
  if (!scene.cache.audio.exists(heliRotor.key)) {
    return false;
  }
  depth += 1;
  if (clip && (clip.isPlaying || clip.isPaused)) {
    return true;
  }
  const volume = effectLoudness(heliRotor.key, heliRotor.volume);
  const next =
    clip ??
    scene.sound.add(heliRotor.key, {
      loop: true,
      volume,
    });
  clip = next;
  if (!next.play({ loop: true, volume })) {
    depth -= 1;
    if (depth === 0) {
      next.destroy();
      clip = null;
    }
    return false;
  }
  if (pauseSoundHeld()) {
    next.pause();
  }
  return true;
}

/** Машина ушла из неба. Петля живёт, пока держит кто-то ещё. */
export function releaseHeliRotor(): void {
  if (depth === 0) {
    return;
  }
  depth -= 1;
  if (depth > 0) {
    return;
  }
  const live = clip;
  clip = null;
  if (!live) {
    return;
  }
  if (live.isPlaying || live.isPaused) {
    live.stop();
  }
  live.destroy();
}
