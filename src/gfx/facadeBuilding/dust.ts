import Phaser from 'phaser';
import { palette } from '../../palette';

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
  const count = Math.max(4, Math.round(width / 26));
  const spanX = right - left;
  for (let i = 0; i < count; i += 1) {
    const r = Math.max(8, Math.round(width * (0.09 + Math.random() * 0.06)));
    const inset = Math.min(r * 0.35, spanX * 0.12);
    const ox = left + inset + Math.random() * Math.max(0, spanX - inset * 2);
    const oy = bottom - r * (0.18 + Math.random() * 0.14);
    const life = 520 + Math.random() * 220;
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

export function spawnPlinthDust(
  puffs: DustPuff[],
  left: number,
  right: number,
  bottom: number,
  width: number,
): void {
  const count = Math.max(2, Math.round(width / 52));
  const spanX = right - left;
  for (let i = 0; i < count; i += 1) {
    const r = Math.max(6, Math.round(width * (0.07 + Math.random() * 0.04)));
    const inset = Math.min(r * 0.4, spanX * 0.15);
    const ox = left + inset + Math.random() * Math.max(0, spanX - inset * 2);
    const oy = bottom - r * 0.22;
    const life = 440 + Math.random() * 160;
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

function fillDisc(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  r: number,
  color: number,
  alpha: number,
): void {
  if (r < 1.5) {
    return;
  }
  const rad = r;
  const r2 = rad * rad;
  const y0 = Math.floor(cy - rad);
  const y1 = Math.ceil(cy + rad);
  gfx.fillStyle(color, alpha);
  for (let y = y0; y <= y1; y += 1) {
    const dy = y + 0.5 - cy;
    const span = r2 - dy * dy;
    if (span <= 0) {
      continue;
    }
    const half = Math.sqrt(span);
    const x0 = Math.ceil(cx - half);
    const x1 = Math.floor(cx + half);
    if (x1 >= x0) {
      gfx.fillRect(x0, y, x1 - x0 + 1, 1);
    }
  }
}
