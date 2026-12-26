import type { FrameLayout } from '../layout';
import { fieldShare } from '../layout';
import { infantry } from '../constants';
import type { Sparks } from '../gfx/sparks';
import type { Corpse } from './corpse';
import { footOf, type Grunt } from './grunt';
import { sprayBlood, tearGrunt, type Limb } from './limb';
import { bodyBox, type SheetCache } from './sheet';

export function woundGrunt(
  grunt: Grunt,
  amount: number,
  sheets: SheetCache,
  limbs: Limb[],
  corpses: Corpse[],
  sparks: Sparks,
  view: FrameLayout | null,
  clock: number,
  onKill: (points: number, rx: number, ry: number) => void,
  blast?: { x: number; y: number },
  atX?: number,
  atY?: number,
): void {
  if (!grunt.alive || amount <= 0) {
    return;
  }
  const mark = bodyBox(sheets, grunt);
  const x = atX ?? blast?.x ?? (mark.left + mark.right) / 2;
  const y = atY ?? blast?.y ?? (mark.top + mark.bottom) / 2;
  grunt.hp -= amount;
  if (grunt.hp > 0) {
    bloodHit(grunt, x, y, sheets, limbs, sparks);
    return;
  }
  grunt.alive = false;
  corpses.push(remains(grunt, blast !== undefined, clock));
  if (blast) {
    tearGrunt(grunt, blast, limbs, sheets);
  } else {
    const foot = footOf(grunt);
    sparks.add(x, y, infantry.bloodHit.sparkMs, 'blood');
    sprayBlood(limbs, x, y, foot, grunt.y, infantry.bloodHit.sprayKill);
  }
  fell(grunt.score, x, y, view, onKill);
}

/** Кровь из точки пули, без вспышки фигуры. */
function bloodHit(
  grunt: Grunt,
  x: number,
  y: number,
  sheets: SheetCache,
  limbs: Limb[],
  sparks: Sparks,
): void {
  const foot = footOf(grunt);
  const mark = bodyBox(sheets, grunt);
  const atX = Math.min(mark.right, Math.max(mark.left, x));
  const atY = Math.min(mark.bottom, Math.max(mark.top, y));
  sparks.add(atX, atY, infantry.bloodHit.sparkMs, 'blood');
  sprayBlood(limbs, atX, atY, foot, grunt.y, infantry.bloodHit.sprayGraze);
}

function remains(grunt: Grunt, torn: boolean, clock: number): Corpse {
  const u = grunt.moveT >= 1 ? 1 : 1 - (1 - grunt.moveT) * (1 - grunt.moveT);
  return {
    lane: grunt.lane,
    rx: grunt.sx + (grunt.tx - grunt.sx) * u,
    flip: grunt.heading < 0,
    x: grunt.x,
    y: grunt.y,
    w: grunt.w,
    h: grunt.h,
    drawHeight: grunt.drawHeight,
    look: grunt.look,
    born: clock,
    torn,
  };
}

/** Доля поля, откуда бонус падает на дорожку. */
function fell(
  points: number,
  x: number,
  y: number,
  view: FrameLayout | null,
  onKill: (points: number, rx: number, ry: number) => void,
): void {
  const field = view?.field;
  if (!field) {
    onKill(points, 0.5, 0.5);
    return;
  }
  const share = fieldShare(field, x, y);
  onKill(points, share.rx, share.ry);
}
