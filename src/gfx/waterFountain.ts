import Phaser from 'phaser';
import { palette } from '../palette';
import { hash } from './pix';

const fountainMs = 560;
const dropCount = 18;

type Drop = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: number;
};

type Fountain = {
  x: number;
  y: number;
  life: number;
  scale: number;
  drops: Drop[];
};

/** Столб фонтана, кольцо и капли. Цвета моря из палитры, без листа. */
export class WaterFountains {
  private items: Fountain[] = [];

  add(x: number, y: number, scale = 1): void {
    const ox = Math.round(x);
    const oy = Math.round(y);
    const fit = scale > 0 ? scale : 1;
    this.items.push({
      x: ox,
      y: oy,
      life: 0,
      scale: fit,
      drops: spray(ox, oy, fit),
    });
  }

  step(delta: number): void {
    const dt = delta / 1000;
    const next: Fountain[] = [];
    for (const item of this.items) {
      item.life += delta;
      if (item.life >= fountainMs) {
        continue;
      }
      for (const drop of item.drops) {
        drop.vy += 820 * item.scale * dt;
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
      }
      next.push(item);
    }
    this.items = next;
  }

  draw(gfx: Phaser.GameObjects.Graphics): void {
    for (const item of this.items) {
      paint(gfx, item);
    }
  }
}

function spray(x: number, y: number, scale: number): Drop[] {
  const drops: Drop[] = [];
  for (let i = 0; i < dropCount; i += 1) {
    const n = hash(x + i, y);
    const column = i < 8;
    const tilt = ((hash(i, x) % 17) - 8) / 10;
    const side = i % 2 === 0 ? -1 : 1;
    const ang = column
      ? -Math.PI / 2 + tilt * 0.18
      : -Math.PI / 2 + side * (0.2 + (n % 4) * 0.04);
    const speed = column ? 250 + (n % 130) : 100 + (n % 90);
    const dot = n % 3 === 0 ? 2 : 1;
    drops.push({
      x,
      y,
      vx: Math.cos(ang) * speed * scale,
      vy: Math.sin(ang) * speed * scale,
      size: Math.max(1, Math.round(dot * scale)),
      color: dropColor(n),
    });
  }
  return drops;
}

function dropColor(n: number): number {
  if (n % 5 === 0) {
    return palette.creamLite;
  }
  if (n % 2 === 0) {
    return palette.seaLite;
  }
  return palette.sea;
}

function paint(gfx: Phaser.GameObjects.Graphics, item: Fountain): void {
  const t = item.life / fountainMs;
  const alpha = fade(t);
  const grow = ease(Math.min(1, t / 0.34));
  const sink = t < 0.42 ? 1 : Math.max(0, 1 - (t - 0.42) / 0.38);
  const columnH = Math.round(72 * grow * sink * item.scale);
  const ringT = Math.min(1, t / 0.5);
  const rx = Math.round((8 + ringT * 34) * item.scale);
  const ry = Math.max(2, Math.round(rx * 0.36));
  const x = item.x;
  const y = item.y;
  pool(
    gfx,
    x,
    y,
    Math.round(rx * 0.5),
    Math.max(2, Math.round(ry * 0.55)),
    alpha,
  );
  ring(gfx, x, y, rx, ry, palette.seaLite, alpha, false);
  ring(gfx, x, y, rx, ry, palette.creamLite, alpha, true);
  if (columnH > 2) {
    column(gfx, x, y, columnH, alpha);
  }
  paintDrops(gfx, item.drops, alpha);
  if (t < 0.16) {
    flash(gfx, x, y, 1 - t / 0.16, item.scale);
  }
}

function fade(t: number): number {
  if (t < 0.72) {
    return 1;
  }
  return Math.max(0, 1 - (t - 0.72) / 0.28);
}

function ease(u: number): number {
  return 1 - (1 - u) * (1 - u);
}

function pool(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha: number,
): void {
  gfx.fillStyle(palette.sea, alpha);
  for (let row = -ry; row <= ry; row += 1) {
    const span = Math.round(halfSpan(row, rx, ry));
    gfx.fillRect(x - span, y + row, span * 2 + 1, 1);
  }
}

function ring(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: number,
  alpha: number,
  nearOnly: boolean,
): void {
  gfx.fillStyle(color, alpha);
  for (let row = -ry; row <= ry; row += 1) {
    if (nearOnly && row < 1) {
      continue;
    }
    if (hash(row + rx, ry) % 7 === 0) {
      continue;
    }
    const span = halfSpan(row, rx, ry);
    const inner = Math.max(0, span - 2);
    const left = Math.round(x - span);
    const midL = Math.round(x - inner);
    const midR = Math.round(x + inner);
    const right = Math.round(x + span);
    gfx.fillRect(left, y + row, Math.max(1, midL - left), 1);
    gfx.fillRect(midR, y + row, Math.max(1, right - midR), 1);
  }
}

/** Доля ширины подошвы и доля высоты. Струи стоят рядом, одним столбом. */
const strands = [
  { x: -1, reach: 0.18 },
  { x: -0.72, reach: 0.4 },
  { x: -0.48, reach: 0.66 },
  { x: -0.24, reach: 0.9 },
  { x: 0, reach: 1 },
  { x: 0.22, reach: 0.76 },
  { x: 0.46, reach: 0.94 },
  { x: 0.7, reach: 0.48 },
  { x: 1, reach: 0.22 },
] as const;

/** Один столб: внизу шире, струи вертикальные и разной высоты. */
function column(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  h: number,
  alpha: number,
): void {
  const foot = Math.max(5, Math.round(h * 0.2));
  const baseH = Math.max(2, Math.round(h * 0.14));
  gfx.fillStyle(palette.seaDeep, alpha);
  gfx.fillRect(x - foot, y - baseH, foot * 2 + 1, baseH);
  for (let i = 0; i < strands.length; i += 1) {
    const strand = strands[i];
    paintStrand(
      gfx,
      x + Math.round(strand.x * foot),
      y,
      Math.max(2, Math.round(h * strand.reach)),
      alpha,
      i,
    );
  }
}

function paintStrand(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  len: number,
  alpha: number,
  seed: number,
): void {
  const n = Math.max(1, Math.round(len / 2));
  for (let i = 0; i <= n; i += 1) {
    const u = i / n;
    const jag = (hash(i, seed) % 3) - 1;
    gfx.fillStyle(strandColor(u), alpha);
    gfx.fillRect(x + jag - 1, y - i * 2, 3, 2);
  }
  gfx.fillStyle(palette.creamLite, alpha);
  gfx.fillRect(x - 1, y - n * 2 - 2, 3, 2);
}

function strandColor(u: number): number {
  if (u > 0.86) {
    return palette.creamLite;
  }
  if (u > 0.5) {
    return palette.seaLite;
  }
  if (u > 0.2) {
    return palette.sea;
  }
  return palette.seaDeep;
}

function paintDrops(
  gfx: Phaser.GameObjects.Graphics,
  list: readonly Drop[],
  alpha: number,
): void {
  for (const drop of list) {
    const s = drop.size;
    gfx.fillStyle(drop.color, alpha);
    gfx.fillRect(Math.round(drop.x - s / 2), Math.round(drop.y - s / 2), s, s);
  }
}

function flash(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  alpha: number,
  scale: number,
): void {
  const core = Math.max(1, Math.round(2 * scale));
  const bar = Math.max(2, Math.round(5 * scale));
  const thick = Math.max(1, Math.round(scale));
  gfx.fillStyle(palette.creamLite, alpha);
  gfx.fillRect(x - core, y - core, core * 2, core * 2);
  gfx.fillStyle(palette.seaLite, alpha);
  gfx.fillRect(x - bar, y - thick, bar * 2, thick * 2);
}

function halfSpan(row: number, rx: number, ry: number): number {
  if (ry <= 0) {
    return rx;
  }
  const ny = row / ry;
  return rx * Math.sqrt(Math.max(0, 1 - ny * ny));
}
