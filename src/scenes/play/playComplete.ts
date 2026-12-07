import { clearKeep } from '../../keep';
import { stopStageTheme } from '../../stageTheme';
import type { PlayRun } from './PlayRun';
import { syncAimStyle } from './playAim';

/** Кадр замирает. Меню конца ещё не выбрано. */
export function sealGameComplete(run: PlayRun): void {
  run.beaten = true;
  run.cleared = true;
  run.settled = true;
  run.paused = false;
  run.hostiles.freeze();
  run.guns.burn();
  syncAimStyle(run);
  run.hud.setWeapon('rifle');
  run.drops.freeze();
  run.victoryText.setVisible(false);
}

/** Последний уровень пройден. Посередине «ВЫ ПРОШЛИ ИГРУ». */
export function openGameComplete(run: PlayRun): void {
  sealGameComplete(run);
  run.choosing = null;
  run.hud.setHold('complete');
}

/** Заставка. Бой этого захода забывается. */
export function completeToMenu(run: PlayRun): void {
  if (!run.beaten || run.handoff || run.choosing || run.down) {
    return;
  }
  run.guns.quiet();
  stopStageTheme(run.scene);
  clearKeep();
  run.scene.scene.start('MainMenu');
}

/** Сложность, затем заход с первой картинки. */
export function completeNewGame(run: PlayRun): void {
  if (!run.beaten || run.handoff || run.choosing || run.down) {
    return;
  }
  run.choosing = 'restart';
  run.hud.setHold('difficulty');
  run.guns.quiet();
}
