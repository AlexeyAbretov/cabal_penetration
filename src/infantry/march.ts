import type { Cover } from '../cover';
import { pointHidden } from '../cover';
import { infantry, volley } from '../constants';
import { scaleHp } from '../difficulty';
import { infantryLooks } from '../infantrySheet';
import type { FrameLayout } from '../layout';
import type { InfantryGroup } from '../wave';
import { footOf, type Grunt } from './grunt';
import { lookOf, readSheet, type SheetCache } from './sheet';

export function birthGrunt(
  group: InfantryGroup,
  hpMul: number,
  view: FrameLayout | null,
): Grunt {
  const lane =
    group.band.far + Math.random() * (group.band.near - group.band.far);
  const heading: -1 | 1 = group.from === 'left' ? 1 : -1;
  const lip = spawnMargin(view);
  const x0 = group.from === 'left' ? -lip : 1 + lip;
  const leg = pickLeg(x0, heading);
  return {
    alive: true,
    hp: scaleHp(infantry.hp, hpMul),
    score: infantry.score,
    lane,
    heading: leg.heading,
    sx: x0,
    tx: leg.to,
    moveT: 0,
    runMs: legMs(Math.abs(leg.to - x0)),
    phase: 'run',
    wait: 0,
    anim: 0,
    look: Math.floor(Math.random() * infantryLooks.length),
    x: 0,
    y: 0,
    w: infantry.width,
    h: infantry.height,
  };
}

export function advanceGrunt(
  grunt: Grunt,
  delta: number,
  covers: readonly Cover[],
  view: FrameLayout | null,
  sheets: SheetCache,
  onFire: (grunt: Grunt, view: FrameLayout) => void,
): void {
  if (grunt.phase === 'run') {
    grunt.anim += delta;
    grunt.moveT = Math.min(1, grunt.moveT + delta / grunt.runMs);
    if (grunt.moveT >= 1) {
      grunt.phase = 'hold';
      grunt.wait = infantry.holdMs;
    }
    return;
  }
  grunt.wait -= delta;
  if (grunt.wait > 0) {
    return;
  }
  if (grunt.phase === 'hold') {
    if (!figureVisible(grunt, covers, sheets)) {
      resumeRun(grunt);
      return;
    }
    grunt.phase = 'aim';
    grunt.wait = volley.leadMs;
    return;
  }
  if (grunt.phase === 'aim') {
    if (!view) {
      return;
    }
    if (figureVisible(grunt, covers, sheets)) {
      onFire(grunt, view);
      grunt.phase = 'burst';
      grunt.wait = infantry.muzzleMs;
      return;
    }
    resumeRun(grunt);
    return;
  }
  if (grunt.phase === 'burst') {
    grunt.phase = 'recover';
    grunt.wait = volley.recoverMs;
    return;
  }
  resumeRun(grunt);
}

/** После залпа или без него — снова выбрать участок бега. */
function resumeRun(grunt: Grunt): void {
  const leg = pickLeg(
    grunt.tx,
    Math.random() < 0.5 ? grunt.heading : flip(grunt.heading),
  );
  grunt.sx = grunt.tx;
  grunt.tx = leg.to;
  grunt.heading = leg.heading;
  grunt.moveT = 0;
  grunt.runMs = legMs(Math.abs(leg.to - grunt.sx));
  grunt.phase = 'run';
  grunt.anim = 0;
}

/**
 * Хотя бы один пиксель стойки не закрыт ближним зданием. Иначе залпа нет.
 */
function figureVisible(
  grunt: Grunt,
  covers: readonly Cover[],
  sheets: SheetCache,
): boolean {
  const spec = lookOf(grunt.look);
  const sheet = readSheet(sheets, grunt.look);
  const foot = footOf(grunt);
  const fw = spec.frameWidth;
  const fh = spec.frameHeight;
  const left = Math.round(grunt.x - fw / 2);
  const top = foot - fh;
  if (!sheet) {
    return !pointHidden(grunt.x, grunt.y, foot, covers);
  }
  const frame = spec.aim;
  const sheetW = sheet.width;
  for (let dy = 0; dy < fh; dy += 1) {
    const destY = top + dy;
    for (let dx = 0; dx < fw; dx += 1) {
      const i = (dy * sheetW + frame * fw + dx) * 4;
      if ((sheet.data[i + 3] ?? 0) < 16) {
        continue;
      }
      if (!pointHidden(left + dx + 0.5, destY + 0.5, foot, covers)) {
        return true;
      }
    }
  }
  return false;
}

/** В выбранную сторону, если там есть кусок пути. Иначе разворот. */
function pickLeg(
  from: number,
  heading: -1 | 1,
): { heading: -1 | 1; to: number } {
  const room = roomAhead(from, heading);
  const face = room < infantry.leg.min ? flip(heading) : heading;
  const span = Math.max(0, roomAhead(from, face));
  const want =
    infantry.leg.min + Math.random() * (infantry.leg.max - infantry.leg.min);
  return { heading: face, to: from + face * Math.min(span, want) };
}

function roomAhead(from: number, heading: -1 | 1): number {
  return heading > 0 ? 1 - infantry.edge - from : from - infantry.edge;
}

/** Доля поля за краем, чтобы коробка целиком была вне кадра. */
function spawnMargin(view: FrameLayout | null): number {
  const field = view?.field;
  if (!field) {
    return infantry.edge;
  }
  return infantry.width / 2 / Math.max(1, field.width);
}

function flip(heading: -1 | 1): -1 | 1 {
  return heading > 0 ? -1 : 1;
}

function legMs(distance: number): number {
  return Math.max(280, (distance / infantry.speed) * 1000);
}
