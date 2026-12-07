import Phaser from 'phaser';
import { afterPicture } from '../../campaign/march';
import { hud } from '../../constants';
import { playVictorySound } from '../../stageTheme';
import type { PlayRun } from './PlayRun';
import { syncAimStyle } from './playAim';
import { spill } from './playDrops';
import { holdMotion } from './playMenus';

export function onKill(
  run: PlayRun,
  points: number,
  rx: number,
  ry: number,
  bar = true,
): void {
  run.hud.addScore(points);
  if (!bar) {
    return;
  }
  spill(run, rx, ry);
  if (run.cleared) {
    return;
  }
  const emptied = run.hud.eat();
  if (run.hostiles.fightingBoss()) {
    return;
  }
  if (emptied && run.hostiles.pendingBoss()) {
    run.hostiles.wakeBoss();
    return;
  }
  if (emptied) {
    armVictory(run);
  }
}

/**
 * Полигон, кнопка B. На картинке с боссом все на поле умирают,
 * остальные сходят с полоски, босс выходит.
 */
export function skipRangeToBoss(
  run: PlayRun,
  key: Phaser.Input.Keyboard.Key | undefined,
): void {
  if (!key || !Phaser.Input.Keyboard.JustDown(key)) {
    return;
  }
  const skipped = run.hostiles.skipToBoss();
  if (skipped === null) {
    return;
  }
  for (let i = 0; i < skipped; i += 1) {
    run.hud.eat();
  }
  if (run.hostiles.pendingBoss()) {
    run.hostiles.wakeBoss();
  }
}

/**
 * Полигон, кнопка N. Полоска пустеет и кадр кончается победой:
 * секунда, слово ПОБЕДА, солдат бежит к горизонту.
 */
export function winRangePicture(
  run: PlayRun,
  key: Phaser.Input.Keyboard.Key | undefined,
): void {
  if (!key || !Phaser.Input.Keyboard.JustDown(key)) {
    return;
  }
  const bar = run.hud.note();
  const left = bar.quota - bar.slain;
  for (let i = 0; i < left; i += 1) {
    run.hud.eat();
  }
  armVictory(run);
}

/** Середина дорожки на строке: полоса, что закрывает центр кадра. */
export function roadCenter(run: PlayRun, y: number): number {
  const view = run.view;
  if (!view) {
    return 0;
  }
  const field = view.field;
  const mid = field.x + field.width / 2;
  const ground = run.picture.ground;
  if (!ground) {
    return mid;
  }
  const limit = view.track.y + view.track.height - 1;
  const row = Math.round(Math.min(limit, Math.max(field.y, y)));
  let bestL = 0;
  let bestR = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  let bestHit = false;
  let runL = -1;
  const consider = (left: number, right: number): void => {
    const center = (left + right) / 2;
    const hit = left <= mid && mid <= right;
    const dist = Math.abs(center - mid);
    if (hit === bestHit && dist >= bestDist) {
      return;
    }
    if (!hit && bestHit) {
      return;
    }
    bestL = left;
    bestR = right;
    bestDist = dist;
    bestHit = hit;
  };
  for (let x = 0; x < view.width; x += 1) {
    const onRoad = ground.at(x, row, field, view.track).dirt;
    if (onRoad) {
      if (runL < 0) {
        runL = x;
      }
      continue;
    }
    if (runL < 0) {
      continue;
    }
    consider(runL, x - 1);
    runL = -1;
  }
  if (runL >= 0) {
    consider(runL, view.width - 1);
  }
  if (bestR < bestL) {
    return mid;
  }
  return (bestL + bestR) / 2;
}

/** Полоска пуста. Секунда на вспышку и щепу, потом кадр замирает. */
export function armVictory(run: PlayRun): void {
  if (run.cleared || run.clearWait > 0) {
    return;
  }
  run.clearWait = hud.victoryStunMs;
}

export function stepVictoryWait(run: PlayRun, delta: number): void {
  if (run.clearWait <= 0) {
    return;
  }
  run.clearWait -= delta;
  if (run.clearWait > 0) {
    return;
  }
  run.clearWait = 0;
  finishVictory(run);
}

/** Солдат бежит по дороге к следующей картинке или концу маршрута. */
export function stepClear(run: PlayRun, delta: number): void {
  if (run.settled) {
    return;
  }
  if (!run.soldier.depart(delta, (y) => roadCenter(run, y))) {
    return;
  }
  run.march.lives = run.hud.livesLeft;
  run.march.score = run.hud.points;
  run.march.grenades = run.grenades.count();
  const next = afterPicture(run.march);
  run.march = next.march;
  if (next.done) {
    run.settled = true;
    run.hud.carry(run.march.score, run.march.lives);
    return;
  }
  run.handoff = run.march;
}

export function finishVictory(run: PlayRun): void {
  if (run.cleared) {
    return;
  }
  run.cleared = true;
  run.hostiles.freeze();
  run.guns.burn();
  syncAimStyle(run);
  run.hud.setWeapon('rifle');
  run.drops.freeze();
  holdMotion(run, true);
  run.victoryText.setVisible(true);
  playVictorySound(run.scene);
}
