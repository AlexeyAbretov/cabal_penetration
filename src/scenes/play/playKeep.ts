import type { Keep } from '../../keep';
import { gameRuntime } from '../../runtime';
import { storeFresh, storeKeep } from '../../keep';
import { recallFieldKeep, noteFieldKeep } from '../../breakable';
import type { PlayRun } from './PlayRun';
import { syncAimStyle } from './playAim';
import { openGameComplete, sealGameComplete } from './playComplete';
import { holdMotion, setHelp, setPaused } from './playMenus';
import { finishVictory } from './playVictory';

export function applyPlayKept(run: PlayRun, kept: Keep): void {
  run.hud.recall(kept.slain, kept.quota, kept.hurt);
  if (!run.resumeClear && !run.down) {
    run.guns.recall(kept.weapon, kept.holdLeft);
    syncAimStyle(run);
    run.hud.setWeapon(kept.weapon);
  }
  if (run.down) {
    run.soldier.lie(kept.angle);
  }
  if (kept.aim) {
    run.controls.restoreAim(kept.aim);
  }
  run.grenades.recall(kept.flights);
  run.fences.recall(kept.wall);
  recallFieldKeep(run.fieldKeepSlots, kept);
  run.bag.recall(kept.bag);
  run.hostiles.recall({
    enemyBag: kept.enemyBag,
    infantry: kept.infantry,
    diver: kept.diver,
    armor: kept.armor,
    boat: kept.boat,
    helicopter: kept.helicopter,
    bomber: kept.bomber,
    chinook: kept.chinook,
    cutter: kept.cutter,
    truck: kept.truck,
    slain: kept.slain,
    settled: run.resumeClear || run.clearWait > 0,
  });
  run.drops.recall(kept.drops);
}

export function openPlayHold(run: PlayRun): void {
  if (run.beaten) {
    holdMotion(run, true);
    if (run.choosing) {
      sealGameComplete(run);
      run.hud.setHold('difficulty');
    } else {
      openGameComplete(run);
    }
  } else if (run.choosing) {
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
  if (run.wantHelp && !run.settled) {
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
  if (!run.seated || run.handoff || gameRuntime().motion11) {
    return;
  }
  const pose = run.soldier.note();
  const gun = run.guns.note();
  const bar = run.hud.note();
  const projected = run.view.field.projected;
  storeKeep({
    v: projected ? 2 : 1,
    aim: projected ? (run.controls.pointer ?? undefined) : undefined,
    flights: projected ? run.grenades.note() : undefined,
    fresh: false,
    march: {
      ...run.march,
      lives: run.hud.livesLeft,
      score: run.hud.points,
      grenades: run.grenades.count() + (projected ? 0 : run.grenades.flying()),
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
    wall: projected ? run.fences.noteSections() : run.fences.note(),
    ...noteFieldKeep(run.fieldKeepSlots),
    drops: run.drops.note(projected),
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
