import { circleHitsRect, hitBox } from '../../hit';
import { grenade, soldierBloodHit, soldierBox } from '../../constants';
import {
  coverSolidAt,
  faceSolidAt,
  strikeSpread,
  type ShotFace,
} from '../../cover';
import { breakableFaces } from '../../breakable';
import { guns, type ShotMark } from '../../guns';
import { readRangeSettings } from '../../rangeSettings';
import { gameRuntime } from '../../runtime';
import { playGameOverSound } from '../../stageTheme';
import type { PlayRun } from './PlayRun';
import { moveAim, syncAimStyle } from './playAim';
import { covers } from './playFrame';
import { holdMotion } from './playMenus';

/** Полигон с бессмертием: пуля доходит, жизни не снимает. */
function rangeImmortal(): boolean {
  return gameRuntime().isRange && readRangeSettings().immortal;
}

export function onRightClick(run: PlayRun): void {
  if (
    !run.view ||
    run.paused ||
    run.helpOpen ||
    run.rangeOpen ||
    run.choosing ||
    run.cleared ||
    run.down
  ) {
    return;
  }
  const pointer = run.controls.pointer;
  if (!pointer) {
    return;
  }
  moveAim(run, pointer.x, pointer.y);
  throwGrenade(run);
}

/** Вспышка с земли только на голом газоне и дороге. */
export function grenadeOnOpenGround(
  run: PlayRun,
  x: number,
  y: number,
): boolean {
  const view = run.view;
  if (!view || y < view.field.y) {
    return false;
  }
  const shield = covers(run);
  if (coverSolidAt(x, y, shield)) {
    return false;
  }
  const faces = [
    ...run.hostiles.faces(1, shield),
    ...breakableFaces(run.fieldForShots, 1),
  ];
  if (faceSolidAt(x, y, faces)) {
    return false;
  }
  if (run.fences.hitsPoint(x, y)) {
    return false;
  }
  return true;
}

/** Фонтан: голая вода. Скала, дом и небо остаются прежним разрывом. */
export function grenadeOnWater(run: PlayRun, x: number, y: number): boolean {
  const view = run.view;
  const ground = run.picture.ground;
  const water = ground?.water;
  if (!view || !ground || !water || ground.grenadeSplash === false) {
    return false;
  }
  if (!grenadeOnOpenGround(run, x, y)) {
    return false;
  }
  return water(x, y, view.field, view.track);
}

/** 1 — полный фонтан. Море 2-1 у горизонта отдаёт меньший множитель. */
export function grenadeSplashScale(run: PlayRun, x: number, y: number): number {
  const view = run.view;
  const scale = run.picture.ground?.waterScale;
  if (!view || !scale) {
    return 1;
  }
  return scale(x, y, view.field, view.track);
}

export function blastFrontWall(run: PlayRun, x: number, y: number): void {
  for (const id of run.fences.blastIds(x, y, grenade.blastRadius)) {
    breakCover(run, id, x, y);
  }
}

export function throwGrenade(run: PlayRun): void {
  run.grenades.throw({
    paused: run.paused || run.helpOpen || run.rangeOpen,
    rolling: run.soldier.rolling,
    from: run.soldier.muzzlePoint(),
    aimX: run.aim.x,
    aimY: run.aim.y,
  });
  run.hud.setGrenades(run.grenades.count());
}

export function resolvePlayerShot(
  run: PlayRun,
  from: { x: number; y: number },
  at: { x: number; y: number },
  shot: ShotMark,
): void {
  if (run.cleared || !run.view) {
    return;
  }
  const box = hitBox(at.x, at.y, shot.reach, shot.reachY);
  const bomb = run.hostiles.intercept(from.x, from.y, at.x, at.y, box);
  if (shot.reach <= guns.rifle.reach && bomb) {
    return;
  }
  const shield = covers(run);
  const faces = [
    ...run.hostiles.faces(shot.damage, shield),
    ...breakableFaces(run.fieldForShots, shot.damage),
    ...wallFaces(run, shot.damage),
  ];
  strikeSpread(box, faces, run.view.field.projected);
}

function wallFaces(run: PlayRun, amount: number): ShotFace[] {
  return run.fences.faces((id, x, y) => {
    strikeCover(run, id, x, y, amount);
  });
}

function strikeCover(
  run: PlayRun,
  id: number,
  x: number,
  y: number,
  amount: number,
): void {
  const verdict = run.fences.chip(id, amount);
  if (verdict !== 'miss') {
    run.fences.spray(id, x, y, verdict === 'down');
  }
}

function breakCover(run: PlayRun, id: number, x: number, y: number): void {
  if (run.fences.ruin(id)) {
    run.fences.spray(id, x, y, true);
  }
}

export function stopOnFence(
  run: PlayRun,
  id: number,
  x: number,
  y: number,
): void {
  const standing = run.fences.standing(id);
  strikeCover(run, id, x, y, 1);
  if (!standing) {
    run.sparks.add(x, y, 120, 'puff');
  }
}

/** Разрыв бомбы: секции в круге и солдат, если тело входит в круг. */
export function splashIncoming(
  run: PlayRun,
  x: number,
  y: number,
  radius: number,
): void {
  for (const id of run.fences.blastIds(x, y, radius)) {
    breakCover(run, id, x, y);
  }
  const body = run.soldier.hurtBox();
  if (!circleHitsRect(x, y, radius, body)) {
    return;
  }
  const cx = Math.min(body.right, Math.max(body.left, x));
  const cy = Math.min(body.bottom, Math.max(body.top, y));
  resolveIncoming(run, cx, cy);
}

export function resolveIncoming(run: PlayRun, atX: number, atY: number): void {
  const body = run.soldier.hurtBox();
  const reached =
    atX >= body.left &&
    atX <= body.right &&
    atY >= body.top &&
    atY <= body.bottom;
  if (!reached) {
    return;
  }
  if (run.soldier.rolling || run.soldier.dying || run.hud.hurt) {
    return;
  }
  const chestX = Math.round((body.left + body.right) / 2);
  const chestY = Math.round(body.top + soldierBox.height * 0.38);
  run.sparks.bloodSpray(chestX, chestY, soldierBloodHit.spray);
  if (run.enemyStrike > 0 && !rangeImmortal()) {
    onLifeLost(run, run.enemyStrike);
  }
}

export function onLifeLost(run: PlayRun, lives: number): void {
  if (run.down || run.handoff || run.clearWait > 0 || run.soldier.dying) {
    return;
  }
  const spent = run.hud.hurtSoldier(lives, true);
  run.march.lives = run.hud.livesLeft;
  run.march.score = run.hud.points;
  run.march.grenades = run.grenades.count();
  if (!spent) {
    return;
  }
  run.guns.quiet();
  run.guns.interrupt(true);
  run.deathSpent = true;
  playGameOverSound(run.scene);
  if (run.soldier.fall(run.soldier.lookDir())) {
    return;
  }
  openDeathScreen(run);
}

export function settleDeath(run: PlayRun): void {
  if (!run.soldier.deathSettled || run.down) {
    return;
  }
  if (!run.deathSpent) {
    run.soldier.rise();
    run.hud.startBlink();
    return;
  }
  openDeathScreen(run);
}

function openDeathScreen(run: PlayRun): void {
  run.guns.quiet();
  if (run.march.continues > 0) {
    run.down = 'continue';
    run.hud.setHold('continue', run.march.continues);
  } else {
    run.down = 'over';
    run.hud.setHold('over');
  }
  holdMotion(run, true);
}

export function restoreRifle(run: PlayRun): void {
  syncAimStyle(run);
  run.hud.setWeapon('rifle');
}
