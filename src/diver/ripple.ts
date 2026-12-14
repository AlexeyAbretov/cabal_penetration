import type Phaser from 'phaser';
import { palette } from '../palette';
import { hash } from '../gfx/pix';

const ringMs = 720;
const ringGap = 130;
const ringCount = 3;
const bubbleMs = 640;
const bubbleCount = 8;

type Ring = {
  x: number;
  y: number;
  life: number;
  delay: number;
  scale: number;
  seed: number;
};

type Bubble = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  lifeMs: number;
  size: number;
};

/**
 * Круги на воде, когда водолаз всплывает, уходит вниз или гибнет.
 * Погружение и смерть — только круги. Всплытие добавляет пузыри
 * на ближней стороне, ближе к камере.
 * Столб и капли фонтана сюда не входят.
 */
export class Ripples {
  private rings: Ring[] = [];
  private bubbles: Bubble[] = [];

  add(
    x: number,
    y: number,
    kind: 'rise' | 'sink' | 'die',
    scale: number,
  ): void {
    const fit = scale > 0 ? scale : 1;
    const ox = Math.round(x);
    const oy = Math.round(y);
    for (let i = 0; i < ringCount; i += 1) {
      this.rings.push({
        x: ox,
        y: oy,
        life: 0,
        delay: i * ringGap,
        scale: fit,
        seed: hash(ox + i, oy),
      });
    }
    if (kind === 'rise') {
      this.bubbles.push(...bubblesAt(ox, oy, fit));
    }
  }

  step(delta: number): void {
    const dt = delta / 1000;
    const rings: Ring[] = [];
    for (const ring of this.rings) {
      ring.life += delta;
      if (ring.life < ring.delay + ringMs) {
        rings.push(ring);
      }
    }
    this.rings = rings;
    const bubbles: Bubble[] = [];
    for (const bubble of this.bubbles) {
      bubble.life += delta;
      if (bubble.life >= bubble.lifeMs) {
        continue;
      }
      bubble.x += bubble.vx * dt;
      bubble.y += bubble.vy * dt;
      bubbles.push(bubble);
    }
    this.bubbles = bubbles;
  }

  draw(gfx: Phaser.GameObjects.Graphics): void {
    for (const ring of this.rings) {
      paintRing(gfx, ring);
    }
    for (const bubble of this.bubbles) {
      paintBubble(gfx, bubble);
    }
  }
}

function bubblesAt(x: number, y: number, scale: number): Bubble[] {
  const list: Bubble[] = [];
  for (let i = 0; i < bubbleCount; i += 1) {
    const n = hash(x + i * 3, y + 5);
    const side = ((n % 11) - 5) * scale;
    const front = (5 + (n % 8)) * scale;
    list.push({
      x: x + side,
      y: y + front,
      vx: ((n % 5) - 2) * 10 * scale,
      vy: -(18 + (n % 16)) * scale,
      life: 0,
      lifeMs: bubbleMs + (n % 160),
      size: n % 3 === 0 ? 2 : 1,
    });
  }
  return list;
}

function paintRing(gfx: Phaser.GameObjects.Graphics, ring: Ring): void {
  const age = ring.life - ring.delay;
  if (age < 0) {
    return;
  }
  const t = age / ringMs;
  const alpha = t < 0.12 ? t / 0.12 : Math.max(0, 1 - (t - 0.12) / 0.88);
  const rx = Math.max(3, Math.round((5 + t * 26) * ring.scale));
  const ry = Math.max(2, Math.round(rx * 0.34));
  outline(gfx, ring.x, ring.y, rx, ry, palette.seaLite, alpha, ring.seed);
  outline(
    gfx,
    ring.x,
    ring.y + 1,
    Math.max(2, rx - 2),
    Math.max(1, ry - 1),
    palette.creamLite,
    alpha * 0.8,
    ring.seed + 3,
  );
}

function paintBubble(gfx: Phaser.GameObjects.Graphics, bubble: Bubble): void {
  const t = bubble.life / bubble.lifeMs;
  const alpha = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.55) / 0.45);
  const x = Math.round(bubble.x);
  const y = Math.round(bubble.y);
  const s = bubble.size;
  gfx.fillStyle(palette.creamLite, alpha);
  gfx.fillRect(x - s, y, s * 2 + 1, 1);
  gfx.fillRect(x, y - s, 1, s * 2 + 1);
  gfx.fillStyle(palette.seaLite, alpha);
  gfx.fillRect(x - 1, y, 1, 1);
  gfx.fillRect(x + 1, y, 1, 1);
}

function outline(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: number,
  alpha: number,
  seed: number,
): void {
  if (alpha <= 0) {
    return;
  }
  gfx.fillStyle(color, alpha);
  for (let dx = -rx; dx <= rx; dx += 1) {
    if (hash(seed, dx + rx) % 5 === 0) {
      continue;
    }
    const nx = dx / Math.max(1, rx);
    const inside = 1 - nx * nx;
    if (inside <= 0) {
      continue;
    }
    const span = Math.max(1, Math.round(ry * Math.sqrt(inside)));
    gfx.fillRect(x + dx, y - span, 1, 1);
    gfx.fillRect(x + dx, y + span, 1, 1);
  }
}
