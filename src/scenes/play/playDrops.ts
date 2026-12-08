import Phaser from 'phaser';
import {
  bonus,
  fivek,
  medal,
  pickup,
  star,
  tenk,
  ton,
  type DropKind,
} from '../../constants';
import type { WeaponId } from '../../guns';
import type { PlayRun } from './PlayRun';
import { syncAimStyle } from './playAim';

export function spill(run: PlayRun, rx: number, ry: number): void {
  spillAt(run, run.hostiles.takeKillDrops(), rx, ry);
}

export function spillAt(
  run: PlayRun,
  kinds: readonly DropKind[],
  rx: number,
  ry: number,
): void {
  const step = 0.1;
  kinds.forEach((kind, index) => {
    if (!weaponMayDrop(run, kind)) {
      return;
    }
    const shift = (index - (kinds.length - 1) / 2) * step;
    run.drops.spawn(kind, Math.min(0.94, Math.max(0.06, rx + shift)), ry);
  });
}

export function takeDrop(run: PlayRun, kind: DropKind): void {
  if (kind === 'grenades') {
    run.grenades.add(pickup.grenades);
    run.hud.setGrenades(run.grenades.count());
    return;
  }
  if (kind === 'star') {
    run.hud.addScore(star.score);
    return;
  }
  if (kind === 'bonus') {
    run.hud.addScore(bonus.score);
    return;
  }
  if (kind === 'medal') {
    run.hud.addScore(medal.score);
    return;
  }
  if (kind === 'ton') {
    run.hud.addScore(ton.score);
    return;
  }
  if (kind === 'fivek') {
    run.hud.addScore(fivek.score);
    return;
  }
  if (kind === 'tenk') {
    run.hud.addScore(tenk.score);
    return;
  }
  run.guns.equip(kind);
  syncAimStyle(run);
  run.hud.setWeapon(kind);
}

/** Полигон: временный ствол падает у прицела. */
export function spawnRangeWeaponDrop(
  run: PlayRun,
  key: Phaser.Input.Keyboard.Key | undefined,
  kind: Extract<WeaponId, 'machinegun' | 'shotgun'>,
): void {
  if (!key || !Phaser.Input.Keyboard.JustDown(key)) {
    return;
  }
  if (!weaponMayDrop(run, kind)) {
    return;
  }
  const field = run.view.field;
  const rx = Phaser.Math.Clamp((run.aim.x - field.x) / field.width, 0.06, 0.94);
  const ry = Phaser.Math.Clamp(
    (run.aim.y - field.y) / field.height,
    0.12,
    0.75,
  );
  run.drops.spawn(kind, rx, ry);
}

/**
 * Пулемёт и дробовик — один ствол на поле. Второй не сыплется, пока первый
 * ещё падает, лежит не подобранный или уже в руках.
 */
function weaponMayDrop(run: PlayRun, kind: DropKind): boolean {
  if (kind !== 'machinegun' && kind !== 'shotgun') {
    return true;
  }
  const held = run.guns.note().weapon;
  if (held === 'machinegun' || held === 'shotgun') {
    return false;
  }
  return !run.drops.looseWeapon();
}
