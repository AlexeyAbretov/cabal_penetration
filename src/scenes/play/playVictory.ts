import { afterPicture, openMarch } from '../../campaign/march';
import { gameRuntime } from '../../runtime';
import { hud } from '../../constants';
import { clearResume, storeLevelResume } from '../../resume';
import { playVictorySound } from '../../stageTheme';
import type { PlayRun } from './PlayRun';
import { syncAimStyle } from './playAim';
import { openGameComplete } from './playComplete';
import { holdMotion } from './playMenus';

/** Ряд пробежки: своя земля или середина дороги. */
function departX(run: PlayRun, y: number): number {
  const view = run.view;
  if (!view) {
    return 0;
  }
  const depart = run.picture.ground?.depart;
  if (depart) {
    return depart(y, view.field);
  }
  return roadCenter(run, y);
}

/** Середина дорожки на строке: полоса, что закрывает центр кадра. */
function roadCenter(run: PlayRun, y: number): number {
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

/** Ступни на открытой воде этой картинки. Суши и неба здесь нет. */
function feetWet(run: PlayRun, x: number, y: number): boolean {
  const view = run.view;
  const water = run.picture.ground?.water;
  if (!view || !water) {
    return false;
  }
  return water(x, y, view.field, view.track);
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
  const arrived = run.soldier.depart(
    delta,
    (y) => departX(run, y),
    (x, y) => feetWet(run, x, y),
    () => {
      const view = run.view;
      const linger = run.picture.ground?.departLinger;
      if (!view || !linger) {
        return null;
      }
      return linger(view.field);
    },
  );
  if (!arrived) {
    return;
  }
  if (gameRuntime().motion11) {
    run.handoff = openMarch(gameRuntime().defaultDifficulty);
    return;
  }
  run.march.lives = run.hud.livesLeft;
  run.march.score = run.hud.points;
  run.march.grenades = run.grenades.count();
  const next = afterPicture(run.march);
  run.march = next.march;
  if (next.done) {
    clearResume();
    run.hud.carry(run.march.score, run.march.lives);
    openGameComplete(run);
    return;
  }
  storeLevelResume(run.march);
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
