import Phaser from 'phaser';
import { marchPicture } from '../../campaign/march';
import { readLevelSearch, type LevelSlot } from '../../levelSearch';
import { gameRuntime } from '../../runtime';
import type { PlayRun } from './PlayRun';
import { armVictory } from './playVictory';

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
 * Босс на кадре сначала доигрывает гибель, победа — после неё.
 */
export function winRangePicture(
  run: PlayRun,
  key: Phaser.Input.Keyboard.Key | undefined,
): void {
  if (!key || !Phaser.Input.Keyboard.JustDown(key)) {
    return;
  }
  const boss = run.hostiles.slayBoss();
  wipeField(run);
  if (boss) {
    return;
  }
  const bar = run.hud.note();
  const left = bar.quota - bar.slain;
  for (let i = 0; i < left; i += 1) {
    run.hud.eat();
  }
  armVictory(run);
}

/** Кто уже на кадре, доигрывает гибель. Полоска и очки не с этой смерти. */
function wipeField(run: PlayRun): void {
  run.quietKills = true;
  try {
    run.hostiles.slayField();
  } finally {
    run.quietKills = false;
  }
}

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
  if (!gameRuntime().isRange) {
    return;
  }
  applyLevelSearch(run);
}
