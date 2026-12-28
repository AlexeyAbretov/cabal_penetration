import { infantry } from '../constants';
import { palette } from '../palette';
import { carve, lowest, type Dot, type LimbKind, type Part } from './carve';
import { footOf, type Grunt } from './grunt';
import {
  blockDots,
  bodyBox,
  frameDots,
  lookOf,
  poseOf,
  readSheet,
  type SheetCache,
} from './sheet';

/** Кусок фигуры или капля крови. Пиксели свои, от центра. */
export type Limb = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Четверть оборота, пока кусок в воздухе. На земле замирает. */
  quarter: number;
  tumble: number;
  spin: -1 | 1;
  pixels: Dot[];
  life: number;
  max: number;
  /**
   * Подошва в момент смерти: глубина для закрытия и земля, куда падает кусок.
   */
  foot: number;
  /** Порядок рисования — глубина бойца, не высота полёта. */
  sortY: number;
  rest: boolean;
  bounces: number;
  blood: boolean;
};

/**
 * Живая клетка рвётся по телу. Вспышка у дула в куски не входит: берётся
 * стойка.
 */
export function tearGrunt(
  grunt: Grunt,
  blast: { x: number; y: number },
  limbs: Limb[],
  sheets: SheetCache,
): void {
  const spec = lookOf(grunt.look);
  const sheet = readSheet(sheets, grunt.look);
  const pose = poseOf(grunt);
  const frame = grunt.phase === 'burst' ? spec.aim : pose.frame;
  const dots = sheet
    ? frameDots(sheet, frame, pose.flip, grunt, sheets.camera)
    : blockDots(grunt);
  const foot = footOf(grunt);
  for (const part of carve(dots)) {
    limbs.push(limbOf(part, blast, foot, grunt.y, infantry.corpseMs));
  }
  sprayBlood(
    limbs,
    grunt.x,
    (bodyBox(sheets, grunt).top + foot) / 2,
    foot,
    grunt.y,
    14,
  );
}

export function sprayBlood(
  limbs: Limb[],
  x: number,
  y: number,
  foot: number,
  sortY: number,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const ang = -Math.PI * (0.12 + Math.random() * 0.76);
    const speed = 40 + Math.random() * 120;
    const life = 480 + Math.random() * 360;
    const thick = Math.random() < 0.6;
    const color = Math.random() < 0.45 ? palette.bloodDeep : palette.blood;
    const pixels: Dot[] = [{ dx: 0, dy: 0, color }];
    if (thick) {
      pixels.push({ dx: 1, dy: 0, color });
      pixels.push({ dx: 0, dy: 1, color });
    }
    limbs.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 4,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      quarter: 0,
      tumble: 0,
      spin: 1,
      pixels,
      life,
      max: life,
      foot,
      sortY,
      rest: false,
      bounces: 0,
      blood: true,
    });
  }
}

export function stepLimbs(limbs: readonly Limb[], delta: number): Limb[] {
  const dt = delta / 1000;
  const next: Limb[] = [];
  for (const limb of limbs) {
    limb.life -= delta;
    if (limb.life <= 0) {
      continue;
    }
    if (!limb.rest) {
      limb.vy += 920 * dt;
      limb.x += limb.vx * dt;
      limb.y += limb.vy * dt;
      if (!limb.blood) {
        limb.tumble += delta;
        if (limb.tumble >= 80) {
          const steps = Math.floor(limb.tumble / 80);
          limb.tumble -= steps * 80;
          limb.quarter = (limb.quarter + steps * limb.spin) & 3;
        }
      }
      const drop = lowest(limb.pixels, limb.quarter);
      if (limb.y + drop >= limb.foot && limb.vy > 0) {
        limb.y = limb.foot - drop;
        limb.bounces += 1;
        if (limb.bounces >= 2 || limb.blood) {
          limb.rest = true;
          limb.vx = 0;
          limb.vy = 0;
        } else {
          limb.vy *= -0.32;
          limb.vx *= 0.55;
        }
      }
    }
    next.push(limb);
  }
  return next;
}

function limbOf(
  part: Part,
  blast: { x: number; y: number },
  foot: number,
  sortY: number,
  life: number,
): Limb {
  let sx = 0;
  let sy = 0;
  for (const dot of part.dots) {
    sx += dot.x;
    sy += dot.y;
  }
  const cx = sx / part.dots.length;
  const cy = sy / part.dots.length;
  const flight = kick(part.kind, cx, cy, blast);
  return {
    x: cx,
    y: cy,
    vx: flight.vx,
    vy: flight.vy,
    quarter: 0,
    tumble: 0,
    spin: Math.random() < 0.5 ? -1 : 1,
    pixels: part.dots.map((dot) => ({
      dx: dot.x - cx,
      dy: dot.y - cy,
      color: dot.color,
    })),
    life,
    max: life,
    foot,
    sortY,
    rest: false,
    bounces: 0,
    blood: false,
  };
}

function kick(
  kind: LimbKind,
  cx: number,
  cy: number,
  blast: { x: number; y: number },
): { vx: number; vy: number } {
  const dx = cx - blast.x;
  const dy = cy - blast.y;
  const dist = Math.hypot(dx, dy) || 1;
  const awayX = dx / dist;
  const side =
    kind === 'armL' || kind === 'legL'
      ? -1
      : kind === 'armR' || kind === 'legR'
        ? 1
        : awayX < 0
          ? -1
          : 1;
  const up =
    kind === 'head'
      ? 190
      : kind === 'torso'
        ? 80
        : kind === 'armL' || kind === 'armR'
          ? 120
          : 50;
  const wide =
    kind === 'head'
      ? 36
      : kind === 'torso'
        ? 28
        : kind === 'armL' || kind === 'armR'
          ? 110
          : 90;
  return {
    vx: awayX * 55 + side * wide * (0.7 + Math.random() * 0.45),
    vy: -(up * (0.75 + Math.random() * 0.4)) + Math.min(0, (dy / dist) * 30),
  };
}
