import { storeBossResume } from '../../resume';
import type { PlayRun } from './PlayRun';

/** Босс вышел. Заставка продолжит с него, не с первой картинки. */
export function rememberBoss(run: PlayRun): void {
  storeBossResume({
    ...run.march,
    lives: run.hud.livesLeft,
    score: run.hud.points,
    grenades: run.grenades.count() + run.grenades.flying(),
  });
}
