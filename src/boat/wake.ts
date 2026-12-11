import type Phaser from 'phaser';
import { palette } from '../palette';
import { hash } from '../gfx/pix';

type Kind = 'trail' | 'idle' | 'bow';

type Mark = {
  x: number;
  y: number;
  life: number;
  lifeMs: number;
  scale: number;
  seed: number;
  kind: Kind;
};

const lifeMs: Record<Kind, number> = {
  trail: 1100,
  idle: 1400,
  bow: 800,
};

/**
 * Волны у катера. На ходу след остаётся за кормой и гаснет.
 * На месте кольца вспыхивают у корпуса и тоже гаснут.
 */
export class BoatWake {
  private readonly marks: Mark[] = [];

  step(delta: number): void {
    let kept = 0;
    for (const mark of this.marks) {
      mark.life += delta;
      if (mark.life < mark.lifeMs) {
        this.marks[kept] = mark;
        kept += 1;
      }
    }
    this.marks.length = kept;
  }

  add(x: number, y: number, scale: number, kind: Kind): void {
    if (scale <= 0) {
      return;
    }
    this.marks.push({
      x: Math.round(x),
      y: Math.round(y),
      life: 0,
      lifeMs: lifeMs[kind],
      scale,
      seed: hash(Math.round(x), Math.round(y) + this.marks.length),
      kind,
    });
    if (this.marks.length > 120) {
      this.marks.splice(0, this.marks.length - 120);
    }
  }

  /** Всплеск в момент гибели, шире обычной волны. */
  splash(x: number, y: number, scale: number): void {
    this.add(x, y, scale * 1.7, 'idle');
    this.add(x - 12, y, scale, 'idle');
    this.add(x + 14, y, scale * 0.9, 'bow');
  }

  paint(
    gfx: Phaser.GameObjects.Graphics,
    hide: (x: number, y: number) => boolean,
  ): void {
    gfx.clear();
    for (const mark of this.marks) {
      paintMark(gfx, mark, hide);
    }
  }
}

function paintMark(
  gfx: Phaser.GameObjects.Graphics,
  mark: Mark,
  hide: (x: number, y: number) => boolean,
): void {
  const t = mark.life / mark.lifeMs;
  const alpha = t < 0.3 ? 1 : Math.max(0, 1 - (t - 0.3) / 0.7);
  if (alpha <= 0) {
    return;
  }
  const s = Math.max(0.45, mark.scale);
  const drift = mark.kind === 'trail' ? Math.round(t * 12 * s) : 0;
  const x = mark.x - drift;
  const y = mark.y;
  const rx = radius(mark.kind, t, s);
  const ry = Math.max(1, Math.round(rx * (mark.kind === 'idle' ? 0.38 : 0.28)));
  ring(gfx, x, y, rx, ry, palette.creamLite, alpha, mark.seed, hide);
  ring(
    gfx,
    x,
    y + 1,
    Math.max(2, rx - 2),
    Math.max(1, ry - 1),
    palette.seaLite,
    alpha * 0.9,
    mark.seed + 3,
    hide,
  );
  if (mark.kind !== 'trail') {
    return;
  }
  foam(
    gfx,
    x,
    y,
    Math.max(4, Math.round((8 + t * 14) * s)),
    alpha,
    mark.seed,
    hide,
  );
}

function radius(kind: Kind, t: number, scale: number): number {
  if (kind === 'idle') {
    return Math.max(4, Math.round((8 + t * 16) * scale));
  }
  if (kind === 'bow') {
    return Math.max(3, Math.round((4 + t * 8) * scale));
  }
  return Math.max(3, Math.round((5 + t * 12) * scale));
}

function ring(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: number,
  alpha: number,
  seed: number,
  hide: (x: number, y: number) => boolean,
): void {
  gfx.fillStyle(color, alpha);
  for (let dx = -rx; dx <= rx; dx += 1) {
    const nx = dx / rx;
    const inside = 1 - nx * nx;
    if (inside <= 0 || hash(seed, dx + rx) % 4 === 0) {
      continue;
    }
    const span = Math.max(1, Math.round(ry * Math.sqrt(inside)));
    const px = x + dx;
    dot(gfx, px, y - span, hide);
    if (span > 0) {
      dot(gfx, px, y + span, hide);
    }
  }
}

function foam(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  len: number,
  alpha: number,
  seed: number,
  hide: (x: number, y: number) => boolean,
): void {
  gfx.fillStyle(palette.creamLite, alpha);
  for (let i = 0; i < len; i += 1) {
    if (hash(seed, i + 11) % 3 === 0) {
      continue;
    }
    dot(gfx, x - i, y + (i % 2), hide);
  }
}

function dot(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  hide: (x: number, y: number) => boolean,
): void {
  if (hide(x, y)) {
    return;
  }
  gfx.fillRect(x, y, 1, 1);
}
