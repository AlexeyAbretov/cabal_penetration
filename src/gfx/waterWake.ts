import type Phaser from 'phaser';
import { palette } from '../palette';
import { hash } from './pix';

/** Сколько живёт одна брызга следа и как часто ставится новая. */
const lifeMs = 1200;
const gapMs = 90;

type Mark = {
  x: number;
  y: number;
  life: number;
  scale: number;
  seed: number;
};

/**
 * След на воде позади того, кто уходит вглубь.
 * Метки остаются на месте и гаснут: ближе к телу пена, дальше она шире.
 */
export class WaterWake {
  private readonly marks: Mark[] = [];
  private gap = 0;

  get alive(): boolean {
    return this.marks.length > 0;
  }

  step(delta: number): void {
    this.gap = Math.max(0, this.gap - delta);
    let kept = 0;
    for (const mark of this.marks) {
      mark.life += delta;
      if (mark.life < lifeMs) {
        this.marks[kept] = mark;
        kept += 1;
      }
    }
    this.marks.length = kept;
  }

  /** Новая метка у кромки, если прошла пауза. */
  touch(x: number, y: number, scale: number): void {
    if (this.gap > 0 || scale <= 0) {
      return;
    }
    this.gap = gapMs;
    const px = Math.round(x);
    const py = Math.round(y);
    this.marks.push({
      x: px,
      y: py,
      life: 0,
      scale,
      seed: hash(px, py),
    });
  }

  clear(): void {
    this.marks.length = 0;
    this.gap = 0;
  }

  paint(gfx: Phaser.GameObjects.Graphics): void {
    for (const mark of this.marks) {
      paintMark(gfx, mark);
    }
  }
}

function paintMark(gfx: Phaser.GameObjects.Graphics, mark: Mark): void {
  const t = mark.life / lifeMs;
  const alpha = t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.65);
  if (alpha <= 0) {
    return;
  }
  const s = Math.max(0.4, mark.scale);
  const hip = Math.max(4, Math.round(10 * s));
  const reach = Math.max(4, Math.round((7 + t * 18) * s));
  const open = Math.max(2, Math.round((3 + t * 12) * s));
  const x = mark.x;
  const y = mark.y;
  stroke(
    gfx,
    x - hip,
    y,
    x - hip - open,
    y + reach,
    palette.creamLite,
    alpha,
    mark.seed,
  );
  stroke(
    gfx,
    x + hip,
    y,
    x + hip + open,
    y + reach,
    palette.creamLite,
    alpha,
    mark.seed + 1,
  );
  stroke(
    gfx,
    x - hip + 2,
    y + 1,
    x - Math.round(open * 0.55),
    y + Math.round(reach * 0.65),
    palette.seaLite,
    alpha,
    mark.seed + 2,
  );
  stroke(
    gfx,
    x + hip - 2,
    y + 1,
    x + Math.round(open * 0.55),
    y + Math.round(reach * 0.65),
    palette.seaLite,
    alpha,
    mark.seed + 3,
  );
  gfx.fillStyle(palette.creamLite, alpha);
  gfx.fillRect(x - hip - 2, y, 3, 1);
  gfx.fillRect(x + hip - 1, y, 3, 1);
  ripple(
    gfx,
    x,
    y + 1,
    hip + open,
    Math.max(1, Math.round(reach * 0.28)),
    alpha,
    mark.seed,
  );
}

function stroke(
  gfx: Phaser.GameObjects.Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
  alpha: number,
  seed: number,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.round(Math.hypot(dx, dy)));
  gfx.fillStyle(color, alpha);
  for (let i = 0; i <= steps; i += 1) {
    if (hash(seed, i) % 4 === 0) {
      continue;
    }
    const u = i / steps;
    gfx.fillRect(Math.round(x0 + dx * u), Math.round(y0 + dy * u), 1, 1);
  }
}

/** Ближняя дуга: раскрывается к камере, сквозь тело не закрашивает центр. */
function ripple(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha: number,
  seed: number,
): void {
  gfx.fillStyle(palette.seaLite, alpha * 0.85);
  for (let row = 0; row <= ry; row += 1) {
    if (hash(seed, row) % 4 === 0) {
      continue;
    }
    const ny = ry === 0 ? 0 : row / ry;
    const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - ny * ny)));
    if (span < 2) {
      continue;
    }
    gfx.fillRect(x - span, y + row, 2, 1);
    gfx.fillRect(x + span - 1, y + row, 2, 1);
  }
}
