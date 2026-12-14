import type { PlayRun } from './PlayRun';

/**
 * Картинка босса с пустой полоской.
 * Волна не выходит, поле остаётся целым, босс уже в небе.
 */
export function openAtBoss(run: PlayRun): void {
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
