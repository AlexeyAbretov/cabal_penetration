import type Phaser from 'phaser';
import type { StageThemeClip } from './campaign/level';
import {
  bossTheme,
  stageTheme,
  stageThemeClips,
  victorySound,
} from './constants';
import { pauseSoundHeld } from './pauseSound';
import { musicLoudness } from './soundVolume';

/** Какая петля должна звучать, пока идёт кадр. Меню её гасит. */
let liveTheme: 'stage' | 'boss' | null = null;

/** Тема текущего уровня. Меняется при смене главы. */
let liveStageClip: StageThemeClip = stageTheme;

/** Победная запись ещё идёт. Петля ждёт её конца. */
let victoryHold = false;

/**
 * Тема уровней. Уже играет та же запись — кадр её не начинает заново.
 * Другая глава или меню — с начала записи.
 */
export function playStageTheme(
  scene: Phaser.Scene,
  clip: StageThemeClip = stageTheme,
): void {
  liveTheme = 'stage';
  const switched = liveStageClip.key !== clip.key;
  liveStageClip = clip;
  scene.sound.stopByKey(bossTheme.key);
  if (switched) {
    stopStageClips(scene, clip.key);
  }
  if (victoryHold) {
    return;
  }
  startTheme(scene, clip.key, clip.volume);
}

/** Чинук вышел. Тема уровней молчит, пока идёт эта запись. */
export function playBossTheme(scene: Phaser.Scene): void {
  liveTheme = 'boss';
  const stage = scene.sound.get(liveStageClip.key);
  if (stage?.isPlaying) {
    stage.stop();
  }
  if (victoryHold) {
    return;
  }
  startTheme(scene, bossTheme.key, bossTheme.volume);
}

/** Новая картинка открылась. Победная запись дальше не идёт. */
export function stopVictorySound(scene: Phaser.Scene): void {
  victoryHold = false;
  scene.sound.stopByKey(victorySound.key);
}

/** Уход в меню. Следующий бой начнёт тему с начала. */
export function stopStageTheme(scene: Phaser.Scene): void {
  liveTheme = null;
  liveStageClip = stageTheme;
  victoryHold = false;
  stopStageClips(scene);
  scene.sound.stopByKey(bossTheme.key);
  scene.sound.stopByKey(victorySound.key);
}

/**
 * Солдат побежал к следующей картинке. Один раз, без петли.
 * Тема молчит, пока он бежит. На новой картинке запись обрывается.
 */
export function playVictorySound(scene: Phaser.Scene): void {
  if (victoryHold || scene.sound.isPlaying(victorySound.key)) {
    return;
  }
  victoryHold = true;
  liveTheme = null;
  stopStageClips(scene);
  scene.sound.stopByKey(bossTheme.key);
  const sting = scene.sound.add(victorySound.key, {
    loop: false,
    volume: musicLoudness(victorySound.key, victorySound.volume),
  });
  let closed = false;
  const finish = (resume: boolean): void => {
    if (closed) {
      return;
    }
    closed = true;
    victoryHold = false;
    sting.destroy();
    if (resume) {
      resumeHeldTheme(scene);
    }
  };
  sting.once('complete', () => {
    finish(true);
  });
  sting.once('stop', () => {
    finish(false);
  });
  if (!sting.play()) {
    finish(false);
  }
}

/**
 * Чужой звук обрывает петлю, хотя кадр ещё идёт.
 * Если запись молчит, она поднимается снова.
 */
export function reviveTheme(scene: Phaser.Scene): void {
  if (victoryHold) {
    const sting = scene.sound.get(victorySound.key);
    if (sting?.isPlaying) {
      return;
    }
    victoryHold = false;
  }
  resumeHeldTheme(scene);
}

function resumeHeldTheme(scene: Phaser.Scene): void {
  if (liveTheme === 'boss') {
    playBossTheme(scene);
    return;
  }
  if (liveTheme === 'stage') {
    playStageTheme(scene, liveStageClip);
  }
}

function stopStageClips(scene: Phaser.Scene, keepKey?: string): void {
  for (const clip of stageThemeClips) {
    if (keepKey !== undefined && clip.key === keepKey) {
      continue;
    }
    scene.sound.stopByKey(clip.key);
  }
}

function startTheme(scene: Phaser.Scene, key: string, base: number): void {
  const volume = musicLoudness(key, base);
  const theme = scene.sound.get(key);
  if (theme?.isPaused) {
    if (!pauseSoundHeld()) {
      theme.resume();
    }
    return;
  }
  if (theme?.isPlaying) {
    return;
  }
  const clip = theme ?? scene.sound.add(key, { loop: true, volume });
  clip.play({ loop: true, volume });
  if (pauseSoundHeld()) {
    clip.pause();
  }
}
