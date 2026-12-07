import Phaser from 'phaser';
import { marchPicture } from '../../campaign/march';
import type { Keep } from '../../keep';
import { readLevelSearch, type LevelSlot } from '../../levelSearch';
import { storeFresh, storeKeep } from '../../keep';
import { recallFieldKeep, noteFieldKeep } from '../../breakable';
import { gameRuntime } from '../../runtime';
import type { PlayRun } from './PlayRun';
import { syncAimStyle } from './playAim';
import { holdMotion, setHelp, setPaused } from './playMenus';
import { finishVictory } from './playVictory';

/** ?picture= на полигоне. Счёт, жизни и гранаты остаются, ствол сгорает. */
export function applyLevelSearch(run: PlayRun): void {
  const slot = readLevelSearch();
  if (!slot) {
    return;
  }
  jumpToSlot(run, slot);
}

function jumpToSlot(run: PlayRun, slot: LevelSlot): void {
  if (slot.level === run.march.level && slot.picture === run.march.picture) {
    return;
  }
  if (
    run.handoff ||
    run.cleared ||
    run.clearWait > 0 ||
    run.down ||
    run.choosing ||
    run.helpOpen ||
    run.rangeOpen
  ) {
    return;
  }
  try {
    marchPicture({ ...run.march, level: slot.level, picture: slot.picture });
  } catch {
    return;
  }
  run.handoff = {
    ...run.march,
    level: slot.level,
    picture: slot.picture,
    lives: run.hud.livesLeft,
    score: run.hud.points,
    grenades: run.grenades.count(),
  };
  run.guns.quiet();
}

export function onPopLevelSearch(run: PlayRun): void {
  applyLevelSearch(run);
}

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
    run.handoff
  ) {
    return;
  }
  run.scene.input.keyboard?.resetKeys();
  run.guns.interrupt(true);
  run.guns.quiet();
  setPaused(run, true);
}

export function applyPlayKept(run: PlayRun, kept: Keep): void {
  run.hud.recall(kept.slain, kept.quota, kept.hurt);
  if (!run.resumeClear && !run.down) {
    run.guns.recall(kept.weapon, kept.holdLeft);
    syncAimStyle(run);
    run.hud.setWeapon(kept.weapon);
  }
  run.soldier.standShare(kept.ratio, kept.kneel && !run.down);
  if (run.down) {
    run.soldier.lie(kept.angle);
  }
  run.fences.recall(kept.wall);
  recallFieldKeep(run.fieldKeepSlots, kept);
  run.bag.recall(kept.bag);
  run.hostiles.recall({
    enemyBag: kept.enemyBag,
    infantry: kept.infantry,
    armor: kept.armor,
    helicopter: kept.helicopter,
    bomber: kept.bomber,
    chinook: kept.chinook,
    slain: kept.slain,
    settled: run.resumeClear || run.clearWait > 0,
  });
  run.drops.recall(kept.drops);
}

export function openPlayHold(run: PlayRun): void {
  if (run.choosing) {
    run.hud.setHold('difficulty');
    holdMotion(run, true);
  } else if (run.down) {
    run.hud.setHold(run.down, run.march.continues);
    holdMotion(run, true);
  } else if (run.resumeClear) {
    finishVictory(run);
    if (run.paused) {
      setPaused(run, true);
    }
  } else if (run.paused) {
    setPaused(run, true);
  }
  if (run.wantHelp) {
    setHelp(run, true);
  }
}

export function keepStep(run: PlayRun, delta: number): void {
  if (!run.seated || run.handoff) {
    return;
  }
  run.keepTimer += delta;
  if (run.keepTimer < 400) {
    return;
  }
  run.keepTimer = 0;
  writePlayKeep(run);
}

/** Снимок боя. Обновление страницы читает его, пока вкладка не закрыта. */
export function writePlayKeep(run: PlayRun): void {
  if (!run.seated || run.handoff) {
    return;
  }
  const pose = run.soldier.note();
  const gun = run.guns.note();
  const bar = run.hud.note();
  storeKeep({
    v: 1,
    fresh: false,
    march: {
      ...run.march,
      lives: run.hud.livesLeft,
      score: run.hud.points,
      grenades: run.grenades.count() + run.grenades.flying(),
    },
    paused: run.paused,
    help: run.helpOpen,
    choosing: run.choosing,
    down: run.down,
    cleared: run.cleared,
    settled: run.settled,
    clearWait: Math.max(0, run.clearWait),
    clearHold: Math.max(0, run.clearHold),
    angle: pose.angle,
    hurt: bar.hurt,
    slain: bar.slain,
    quota: bar.quota,
    weapon: gun.weapon,
    holdLeft: gun.holdLeft,
    ratio: pose.ratio,
    kneel: pose.kneel,
    wall: run.fences.note(),
    ...noteFieldKeep(run.fieldKeepSlots),
    drops: run.drops.note(),
    bag: run.bag.note(),
    ...run.hostiles.note(),
  });
}

export function remountRangeKeep(run: PlayRun): void {
  run.handoff = {
    ...run.march,
    lives: run.hud.livesLeft,
    score: run.hud.points,
    grenades: run.grenades.count(),
  };
  run.guns.quiet();
  storeFresh(run.handoff);
}
