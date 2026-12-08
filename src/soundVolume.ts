/**
 * Громкость музыки и эффектов. Бой и полигон пишут свои числа.
 * 1 — доля файла как в константах. 0 глушит только свою дорожку.
 */

import type Phaser from 'phaser';
import type { RuntimeKind } from './runtime';

const DEFAULT_LEVEL = 1;

let soundKind: RuntimeKind = 'battle';

/** Бой и полигон зовут это сразу после выбора режима. */
export function bindSoundKind(kind: RuntimeKind): void {
  soundKind = kind;
}

type Kind = 'music' | 'effects';

type Authored = {
  kind: Kind;
  base: number;
};

type Slot = {
  music: number;
  effects: number;
};

const slots: Partial<Record<RuntimeKind, Slot>> = {};
const authored = new Map<string, Authored>();
const effectListeners = new Set<() => void>();

export function musicLevel(): number {
  return bucket().music;
}

export function effectsLevel(): number {
  return bucket().effects;
}

export function setMusicLevel(level: number): void {
  const next = clamp01(level);
  bucket().music = next;
  writeLevel(musicKey(soundKind), next);
}

export function setEffectsLevel(level: number): void {
  const next = clamp01(level);
  bucket().effects = next;
  writeLevel(effectsKey(soundKind), next);
  for (const listener of effectListeners) {
    listener();
  }
}

/** Уже играющая петля ствола берёт новое число, не только следующий выстрел. */
export function followEffects(listener: () => void): () => void {
  effectListeners.add(listener);
  return () => {
    effectListeners.delete(listener);
  };
}

/** Доля файла умножается на ползунок музыки. */
export function musicLoudness(key: string, base: number): number {
  authored.set(key, { kind: 'music', base });
  return base * musicLevel();
}

/** Доля файла умножается на ползунок эффектов. */
export function effectLoudness(key: string, base: number): number {
  authored.set(key, { kind: 'effects', base });
  return base * effectsLevel();
}

/** Ползунок сдвинули. Уже звучащие записи берут новое число. */
export function retuneSounds(scene: Phaser.Scene): void {
  const music = musicLevel();
  const effects = effectsLevel();
  for (const [key, row] of authored) {
    const volume = row.base * (row.kind === 'music' ? music : effects);
    for (const clip of scene.sound.getAll(key)) {
      assignClipVolume(clip, volume);
    }
  }
}

function bucket(): Slot {
  const kind = soundKind;
  const saved = slots[kind];
  if (saved) {
    return saved;
  }
  const next = {
    music: readLevel(musicKey(kind)),
    effects: readLevel(effectsKey(kind)),
  };
  slots[kind] = next;
  return next;
}

function musicKey(kind: RuntimeKind): string {
  return kind === 'range' ? 'cabal-range-music' : 'cabal-music';
}

function effectsKey(kind: RuntimeKind): string {
  return kind === 'range' ? 'cabal-range-effects' : 'cabal-effects';
}

function readLevel(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      return DEFAULT_LEVEL;
    }
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      return DEFAULT_LEVEL;
    }
    return clamp01(value);
  } catch {
    return DEFAULT_LEVEL;
  }
}

function writeLevel(key: string, level: number): void {
  try {
    localStorage.setItem(key, String(level));
  } catch {
    // Приватный режим: ползунок работает, пока открыта вкладка.
  }
}

export function assignClipVolume(
  clip: Phaser.Sound.BaseSound,
  volume: number,
): void {
  if (hasVolume(clip)) {
    clip.volume = volume;
  }
}

function hasVolume(
  clip: Phaser.Sound.BaseSound,
): clip is Phaser.Sound.BaseSound & { volume: number } {
  return 'volume' in clip;
}

function clamp01(level: number): number {
  if (!Number.isFinite(level)) {
    return DEFAULT_LEVEL;
  }
  return Math.min(1, Math.max(0, level));
}
