import type { PlayRun } from './PlayRun';
import { spill } from './playDrops';
import { armVictory } from './playVictory';

export function onKill(
  run: PlayRun,
  points: number,
  rx: number,
  ry: number,
  bar = true,
): void {
  if (run.quietKills) {
    return;
  }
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
