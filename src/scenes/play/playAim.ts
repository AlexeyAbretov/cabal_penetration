import { aimBounds } from '../../layout';
import { resolveAimStyle } from '../../gfx/aim-style';
import type { PlayRun } from './PlayRun';

export function moveAim(run: PlayRun, x: number, y: number): void {
  if (!run.view) {
    return;
  }
  run.aim.aimAt(x, y, aimBounds(run.view));
  syncAimStyle(run);
}

export function syncAimStyle(run: PlayRun): void {
  run.aim.setStyle(
    resolveAimStyle(run.aim.x, run.aim.y, run.guns.note().weapon, run.picture),
  );
}
