import type { Cover } from '../cover';
import { pointHidden } from '../cover';
import { infantry, volley } from '../constants';
import type { WaterAt } from '../ground';
import { scaleHp } from '../difficulty';
import { infantryLooks } from '../infantrySheet';
import type { FrameLayout } from '../layout';
import type { InfantryGroup } from '../wave';
import { strideScale } from '../world/village';
import { marchBounds } from './drySpan';
import { footOf, type Grunt } from './grunt';
import { cellSize, lookOf, readSheet, type SheetCache } from './sheet';

export type MarchContext = {
  view: FrameLayout | null;
  water: WaterAt | null;
};

export function birthGrunt(
  group: InfantryGroup,
  hpMul: number,
  ctx: MarchContext,
): Grunt {
  const lane =
    group.band.far + Math.random() * (group.band.near - group.band.far);
  const heading: -1 | 1 = group.from === 'left' ? 1 : -1;
  const lip = spawnMargin(ctx.view);
  const x0 = group.from === 'left' ? -lip : 1 + lip;
  const march = marchBounds(ctx.view, lane, ctx.water);
  const stride = ctx.view?.field.projected ? strideScale(lane) : 1;
  const leg = pickLeg(x0, heading, march.left, march.right, stride);
  return {
    ...runner(lane, x0, leg.to, stride, hpMul),
    heading: leg.heading,
    look: Math.floor(Math.random() * infantryLooks.length),
    marchL: march.left,
    marchR: march.right,
  };
}

/** Старт на метке макета, затем туда и обратно с одинаковой скоростью. */
export function patrolGrunt(
  mark: { x: number; y: number; turn: number },
  hpMul: number,
): Grunt {
  const { x, y, turn } = mark;
  return {
    ...runner(y, turn, x, strideScale(y), hpMul),
    patrol: true,
    moveT: 1,
    phase: 'hold',
    wait: 3000,
  };
}

function runner(
  lane: number,
  sx: number,
  tx: number,
  stride: number,
  hpMul: number,
): Grunt {
  return {
    alive: true,
    hp: scaleHp(infantry.hp, hpMul),
    score: infantry.score,
    lane,
    heading: tx > sx ? 1 : -1,
    sx,
    tx,
    moveT: 0,
    runMs: legMs(Math.abs(tx - sx), stride),
    phase: 'run',
    wait: 0,
    anim: 0,
    look: 0,
    marchL: infantry.edge,
    marchR: 1 - infantry.edge,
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
      resumeRun(grunt, view);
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
    resumeRun(grunt, view);
    return;
  }
  if (grunt.phase === 'burst') {
    grunt.phase = 'recover';
    grunt.wait = volley.recoverMs;
    return;
  }
  resumeRun(grunt, view);
}

/** После залпа или без него — снова выбрать участок бега. */
function resumeRun(grunt: Grunt, view: FrameLayout | null): void {
  const stride = view?.field.projected ? strideScale(grunt.lane) : 1;
  const leg = grunt.patrol
    ? { to: grunt.sx, heading: flip(grunt.heading) }
    : pickLeg(
        grunt.tx,
        Math.random() < 0.5 ? grunt.heading : flip(grunt.heading),
        grunt.marchL,
        grunt.marchR,
        stride,
      );
  grunt.sx = grunt.tx;
  grunt.tx = leg.to;
  grunt.heading = leg.heading;
  grunt.moveT = 0;
  grunt.runMs = legMs(Math.abs(leg.to - grunt.sx), stride);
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
  const { w: fw, h: fh } = cellSize(spec, grunt.drawHeight);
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
      const sx = Math.floor((dx * spec.frameWidth) / fw);
      const sy = Math.floor((dy * spec.frameHeight) / fh);
      const i = (sy * sheetW + frame * spec.frameWidth + sx) * 4;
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
  left: number,
  right: number,
  stride: number,
): { heading: -1 | 1; to: number } {
  const width = Math.max(0, right - left);
  const minLeg = Math.min(infantry.leg.min * stride, width * 0.35);
  const room = heading > 0 ? right - from : from - left;
  const face = room < minLeg ? flip(heading) : heading;
  const span = Math.max(0, face > 0 ? right - from : from - left);
  const want =
    infantry.leg.min + Math.random() * (infantry.leg.max - infantry.leg.min);
  const to = from + face * Math.min(span, want * stride);
  return {
    heading: face,
    to: Math.min(right, Math.max(left, to)),
  };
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

function legMs(distance: number, stride: number): number {
  return Math.max(280, (distance / (infantry.speed * stride)) * 1000);
}
