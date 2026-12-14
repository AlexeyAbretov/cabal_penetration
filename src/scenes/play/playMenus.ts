import Phaser from 'phaser';
import { openMarch, restartLevel } from '../../campaign/march';
import { clearKeep } from '../../keep';
import { storeLevelResume } from '../../resume';
import { difficultyById } from '../../difficulty';
import type { TouchChrome } from '../../gfx/touch';
import { holdPauseSound } from '../../pauseSound';
import { stopStageTheme } from '../../stageTheme';
import type { PlayRun } from './PlayRun';
import { remountRangeKeep } from './playKeep';

export function touchChrome(run: PlayRun): TouchChrome {
  if (run.beaten || run.down) {
    return 'down';
  }
  if (run.cleared) {
    return 'pause';
  }
  if (run.choosing === 'restart' || run.paused) {
    return 'pause';
  }
  return 'play';
}

export function setPaused(run: PlayRun, paused: boolean): void {
  if (run.beaten) {
    return;
  }
  run.paused = paused;
  run.hud.setHold(paused ? 'pause' : null);
  holdPauseSound(run.scene, paused);
  if (paused) {
    holdMotion(run, true);
  } else if (!run.cleared) {
    holdMotion(run, false);
  }
}

export function holdMotion(run: PlayRun, frozen: boolean): void {
  if (frozen) {
    run.scene.tweens.pauseAll();
    run.scene.anims.pauseAll();
    eachEmitter(run, (emitter) => emitter.pause());
    return;
  }
  run.scene.tweens.resumeAll();
  run.scene.anims.resumeAll();
  eachEmitter(run, (emitter) => emitter.resume());
}

export function startOver(run: PlayRun): void {
  if (!run.paused || run.handoff || run.choosing) {
    return;
  }
  run.choosing = 'restart';
  run.hud.setHold('difficulty');
  run.guns.quiet();
}

export function quitToMainMenu(run: PlayRun): void {
  if (!run.paused || run.handoff || run.choosing || run.down) {
    return;
  }
  run.guns.quiet();
  stopStageTheme(run.scene);
  clearKeep();
  run.scene.scene.start('MainMenu');
}

export function pickDifficulty(run: PlayRun, id: string): void {
  if (!run.choosing || run.handoff || !difficultyById(id)) {
    return;
  }
  const next = openMarch(id);
  run.handoff = next;
  storeLevelResume(next);
  run.guns.quiet();
}

export function acceptRestart(run: PlayRun): void {
  const next = restartLevel(run.march);
  run.handoff = next;
  storeLevelResume(next);
  run.guns.quiet();
}

export function remountRange(run: PlayRun): void {
  remountRangeKeep(run);
}

export function setHelp(run: PlayRun, open: boolean): void {
  if (open === run.helpOpen) {
    return;
  }
  run.helpOpen = open;
  run.hud.setHelp(open, run.controls.fingerHints());
  if (open) {
    holdMotion(run, true);
    return;
  }
  if (!run.paused && !run.choosing && !run.down && !run.rangeOpen) {
    holdMotion(run, false);
  }
}

export function setRange(run: PlayRun, open: boolean): void {
  if (open === run.rangeOpen) {
    return;
  }
  run.rangeOpen = open;
  run.hud.setRange(open);
  if (open) {
    holdMotion(run, true);
    return;
  }
  if (!run.paused && !run.choosing && !run.down && !run.helpOpen) {
    holdMotion(run, false);
  }
}

function eachEmitter(
  run: PlayRun,
  visit: (emitter: Phaser.GameObjects.Particles.ParticleEmitter) => void,
): void {
  for (const child of run.scene.children.list) {
    if (child instanceof Phaser.GameObjects.Particles.ParticleEmitter) {
      visit(child);
    }
  }
}
