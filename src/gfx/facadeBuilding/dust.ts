import Phaser from 'phaser';
import { palette } from '../../palette';
import { fillDisc } from '../fillDisc';

export type DustPuff = {
  x: number;
  y: number;
  ox: number;
  oy: number;
  r: number;
  life: number;
  max: number;
  spin: number;
  tone: number;
  left: number;
  right: number;
};

export const dustTones = [
  palette.cream,
  palette.stoneLite,
  palette.mortar,
  palette.pebble,
] as const;

export function tickDust(puffs: DustPuff[], delta: number): DustPuff[] {
  const dt = delta / 1000;
  const next: DustPuff[] = [];
  for (const puff of puffs) {
    puff.life -= delta;
    if (puff.life <= 0) {
      continue;
    }
    puff.spin += dt * 5;
    puff.x = clamp(puff.ox + Math.sin(puff.spin) * 2, puff.left, puff.right);
    puff.y = puff.oy + Math.cos(puff.spin * 0.7) * 2;
    next.push(puff);
  }
  return next;
}

/** Кирпич при обрушении: чаще и крупнее, чем у камня на цоколе. */
export function spawnFacadeCollapseDust(
  puffs: DustPuff[],
  left: number,
  right: number,
  bottom: number,
  width: number,
): void {
  spawnDust(puffs, left, right, bottom, width, {
    countMin: 4,
    countDiv: 26,
    rMin: 8,
    rBase: 0.09,
    rSpan: 0.06,
    insetR: 0.35,
    insetSpan: 0.12,
    lift: 0.18,
    liftSpan: 0.14,
    life: 520,
    lifeSpan: 220,
  });
}

export function spawnPlinthDust(
  puffs: DustPuff[],
  left: number,
  right: number,
  bottom: number,
  width: number,
): void {
  spawnDust(puffs, left, right, bottom, width, {
    countMin: 2,
    countDiv: 52,
    rMin: 6,
    rBase: 0.07,
    rSpan: 0.04,
    insetR: 0.4,
    insetSpan: 0.15,
    lift: 0.22,
    liftSpan: 0,
    life: 440,
    lifeSpan: 160,
  });
}

type DustSpawn = {
  countMin: number;
  countDiv: number;
  rMin: number;
  rBase: number;
  rSpan: number;
  insetR: number;
  insetSpan: number;
  lift: number;
  liftSpan: number;
  life: number;
  lifeSpan: number;
};

function spawnDust(
  puffs: DustPuff[],
  left: number,
  right: number,
  bottom: number,
  width: number,
  spec: DustSpawn,
): void {
  const count = Math.max(spec.countMin, Math.round(width / spec.countDiv));
  const spanX = right - left;
  for (let i = 0; i < count; i += 1) {
    const r = Math.max(
      spec.rMin,
      Math.round(width * (spec.rBase + Math.random() * spec.rSpan)),
    );
    const inset = Math.min(r * spec.insetR, spanX * spec.insetSpan);
    const ox = left + inset + Math.random() * Math.max(0, spanX - inset * 2);
    const oy = bottom - r * (spec.lift + Math.random() * spec.liftSpan);
    const life = spec.life + Math.random() * spec.lifeSpan;
    puffs.push({
      x: ox,
      y: oy,
      ox,
      oy,
      r,
      life,
      max: life,
      spin: Math.random() * Math.PI * 2,
      tone: dustTones[Math.floor(Math.random() * dustTones.length)]!,
      left,
      right,
    });
  }
}

export function drawDustClouds(
  gfx: Phaser.GameObjects.Graphics,
  puffs: readonly DustPuff[],
): void {
  gfx.clear();
  for (const puff of puffs) {
    const age = 1 - puff.life / puff.max;
    const alpha =
      age < 0.12
        ? (age / 0.12) * 0.94
        : age > 0.55
          ? ((1 - age) / 0.45) * 0.94
          : 0.94;
    if (alpha <= 0) {
      continue;
    }
    drawCloud(
      gfx,
      puff.x,
      puff.y,
      puff.r * (0.72 + age * 0.38),
      puff.tone,
      alpha,
    );
  }
}

function clamp(v: number, min: number, max: number): number {
  if (max < min) {
    return (min + max) / 2;
  }
  return Math.min(max, Math.max(min, v));
}

function drawCloud(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  r: number,
  tone: number,
  alpha: number,
): void {
  const lobes: readonly [number, number, number, number][] = [
    [0, r * 0.28, 0.92, palette.creamDark],
    [-r * 0.5, r * 0.06, 0.64, tone],
    [r * 0.52, r * 0.02, 0.6, tone],
    [0, -r * 0.06, 0.86, tone],
    [0, -r * 0.48, 0.52, palette.stoneLite],
    [-r * 0.16, -r * 0.52, 0.3, palette.creamLite],
  ];
  for (const [dx, dy, scale, color] of lobes) {
    fillDisc(gfx, cx + dx, cy + dy, r * scale, color, alpha);
  }
}
