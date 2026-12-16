import { gameRuntime } from '../../runtime';
import { breakableStep } from '../../breakable';
import { stopGameOverSound, stopVictorySound } from '../../stageTheme';
import type { PlayRun } from './PlayRun';
import { moveAim } from './playAim';
import {
  resolveIncoming,
  resolvePlayerShot,
  restoreRifle,
  settleDeath,
  splashIncoming,
  stopOnFence,
  throwGrenade,
} from './combat';
import { spawnRangeWeaponDrop } from './playDrops';
import { covers, drawBattle } from './playFrame';
import { keepStep } from './playKeep';
import { setHelp, setPaused, setRange, touchChrome } from './playMenus';
import {
  applyLevelSearch,
  skipRangeToBoss,
  winRangePicture,
} from './playRange';
import { stepClear, stepVictoryWait } from './playVictory';

/** Один кадр боя: ввод, волна, запись вкладки. */
export function stepPlayFrame(run: PlayRun, delta: number): void {
  run.controls.setChrome(touchChrome(run));
  run.aim.setShown(!run.controls.hidesAim());
  if (gameRuntime().isRange) {
    const search = window.location.search;
    if (search !== run.levelSearch) {
      run.levelSearch = search;
      applyLevelSearch(run);
    }
  }
  if (run.handoff) {
    const next = run.handoff;
    run.handoff = null;
    run.guns.quiet();
    stopVictorySound(run.scene);
    stopGameOverSound(run.scene);
    run.scene.scene.restart(next);
    return;
  }
  keepStep(run, delta);
  const settingsPressed = run.controls.settingsPressed();
  if (settingsPressed && !run.down && run.clearWait <= 0 && !run.cleared) {
    if (run.helpOpen) {
      setHelp(run, false);
    }
    setRange(run, !run.rangeOpen);
  }
  const helpPressed = run.controls.helpPressed();
  if (helpPressed && !run.down && run.clearWait <= 0 && !run.cleared) {
    if (run.rangeOpen) {
      setRange(run, false);
    }
    setHelp(run, !run.helpOpen);
  }
  if (run.choosing) {
    run.guns.quiet();
    run.controls.sample();
    if (run.rangeOpen && run.controls.escPressed()) {
      setRange(run, false);
    } else if (run.helpOpen && run.controls.escPressed()) {
      setHelp(run, false);
    } else if (run.choosing === 'restart' && run.controls.escPressed()) {
      run.choosing = null;
      run.hud.setHold(run.beaten ? 'complete' : 'pause');
    }
    return;
  }
  if (run.cleared) {
    run.guns.quiet();
    if (!run.beaten && !run.down && run.controls.escPressed()) {
      setPaused(run, !run.paused);
    }
    if (!run.paused) {
      const step = Math.min(delta, 50);
      stepClear(run, step);
      run.hostiles.linger(step);
    }
    run.victoryText.setVisible(!run.paused && !run.beaten);
    if (run.beaten) {
      run.controls.sample();
    }
    drawBattle(run);
    return;
  }
  if (
    run.controls.escPressed() &&
    !run.down &&
    (run.paused || run.clearWait <= 0)
  ) {
    if (run.rangeOpen) {
      setRange(run, false);
    } else if (run.helpOpen) {
      setHelp(run, false);
    } else {
      setPaused(run, !run.paused);
    }
  }
  if (run.paused || run.down || run.helpOpen || run.rangeOpen) {
    run.guns.quiet();
    run.controls.sample();
    return;
  }
  spawnRangeWeaponDrop(run, run.rangeShotgunKey, 'shotgun');
  spawnRangeWeaponDrop(run, run.rangeMachinegunKey, 'machinegun');
  skipRangeToBoss(run, run.rangeBossKey);
  winRangePicture(run, run.rangeWinKey);
  run.grenades.step(Math.min(delta, 50));

  const input = run.controls.sample(run.soldier.rolling);
  const pointer = run.controls.pointer;
  const step = Math.min(delta, 50);
  run.aim.step(step);
  if (run.soldier.dying) {
    run.guns.quiet();
    run.soldier.advanceDeath(step);
  } else {
    if (pointer && !run.controls.hidesAim()) {
      moveAim(run, pointer.x, pointer.y);
    }
    if (input.grenadePressed) {
      throwGrenade(run);
    }
    if (run.soldier.tryRoll(input)) {
      run.guns.interrupt(input.firing);
    }
    if (run.soldier.rolling) {
      run.soldier.advanceRoll(step);
    } else {
      run.soldier.step(
        step,
        input,
        input.firing && run.guns.acceptsTrigger(),
        run.aim.x,
        run.aim.y,
      );
    }
  }

  run.hostiles.step(step, run.view, run.soldier.body().x, covers(run));
  if (run.cleared) {
    run.guns.quiet();
    stepClear(run, step);
    drawBattle(run);
    return;
  }
  const weaponSpent =
    !run.soldier.dying &&
    run.guns.step(step, {
      rolling: run.soldier.rolling,
      triggerDown: input.firing,
      aimX: run.aim.x,
      aimY: run.aim.y,
      muzzlePoint: () => run.soldier.barrelPoint(),
      gripPoint: () => run.soldier.gripPoint(),
      bodyCovers: (x, y) => run.soldier.covers(x, y),
      onShot: (from, at, mark) => {
        run.aim.flash();
        resolvePlayerShot(run, from, at, mark);
      },
    });
  if (weaponSpent) {
    restoreRifle(run);
  }
  if (run.cleared) {
    run.guns.quiet();
    stepClear(run, step);
    drawBattle(run);
    return;
  }
  const blocks = run.fences.blocks();
  for (const shot of run.hostiles.arrive(step, run.view, blocks)) {
    if (run.down || run.handoff) {
      break;
    }
    if (shot.splash !== undefined) {
      splashIncoming(run, shot.x, shot.y, shot.splash);
      continue;
    }
    if (shot.section !== null) {
      stopOnFence(run, shot.section, shot.x, shot.y);
      continue;
    }
    resolveIncoming(run, shot.x, shot.y);
  }
  run.soldier.setAlpha(run.soldier.dying ? 1 : run.hud.stepHurt(step));
  run.sparks.step(step);
  run.debris.step(step);
  breakableStep(run.fieldForStep, step);
  run.drops.step(run.view, run.soldier.body());
  stepVictoryWait(run, step);
  drawBattle(run);
  settleDeath(run);
}
