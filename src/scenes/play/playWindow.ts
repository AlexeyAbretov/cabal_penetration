import Phaser from 'phaser';
import { gameRuntime } from '../../runtime';
import type { PlayRun } from './PlayRun';
import { writePlayKeep } from './playKeep';
import { setPaused } from './playMenus';

export function onHidePage(run: PlayRun): void {
  writePlayKeep(run);
}

export function bindPlayWindow(run: PlayRun): void {
  run.scene.game.events.on(Phaser.Core.Events.HIDDEN, run.pauseOnHidden, run);
  window.addEventListener('pagehide', run.onHidePage);
  window.addEventListener('beforeunload', run.onHidePage);
  if (gameRuntime().isRange) {
    window.addEventListener('popstate', run.onPopLevelSearch);
  }
  run.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, run.dropWindow, run);
  run.windowBound = true;
  if (document.hidden) {
    pauseOnHidden(run);
  }
}

export function dropPlayWindow(run: PlayRun): void {
  run.seated = false;
  run.windowBound = false;
  window.removeEventListener('pagehide', run.onHidePage);
  window.removeEventListener('beforeunload', run.onHidePage);
  window.removeEventListener('popstate', run.onPopLevelSearch);
  run.scene.game.events.off(Phaser.Core.Events.HIDDEN, run.pauseOnHidden, run);
  run.scene.scale.off(Phaser.Scale.Events.RESIZE, run.layout, run);
}

export function pauseOnHidden(run: PlayRun): void {
  if (
    !run.windowBound ||
    run.paused ||
    run.choosing ||
    run.down ||
    run.handoff ||
    run.beaten
  ) {
    return;
  }
  run.scene.input.keyboard?.resetKeys();
  run.guns.interrupt(true);
  run.guns.quiet();
  setPaused(run, true);
}
