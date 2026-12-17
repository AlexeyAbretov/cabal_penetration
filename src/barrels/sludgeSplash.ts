import Phaser from 'phaser';
import { palette } from '../palette';

type Blob = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: number;
  life: number;
  max: number;
};

const tones = [
  palette.grass,
  palette.grassLite,
  palette.grassDark,
  palette.leaf,
  palette.leafLite,
] as const;

/**
 * Брызги зелёной жижи. Капли летят дугой и гаснут.
 * Лужа у подошвы остаётся отдельно, на листе бочки.
 */
export class SludgeSplash {
  private blobs: Blob[] = [];
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(3.5);
  }

  burst(x: number, y: number): void {
    const ox = Math.round(x);
    const oy = Math.round(y);
    for (let i = 0; i < 22; i += 1) {
      this.blobs.push(drop(ox, oy, i % 4 === 0));
    }
  }

  step(delta: number): void {
    const dt = delta / 1000;
    const next: Blob[] = [];
    for (const blob of this.blobs) {
      blob.life -= delta;
      if (blob.life <= 0) {
        continue;
      }
      blob.vy += 860 * dt;
      blob.x += blob.vx * dt;
      blob.y += blob.vy * dt;
      next.push(blob);
    }
    this.blobs = next;
    this.paint();
  }

  private paint(): void {
    const gfx = this.gfx;
    gfx.clear();
    for (const blob of this.blobs) {
      const k = blob.life / blob.max;
      const alpha = k > 0.45 ? 1 : k / 0.45;
      const x = Math.round(blob.x - blob.w / 2);
      const y = Math.round(blob.y - blob.h / 2);
      gfx.fillStyle(blob.color, alpha);
      gfx.fillRect(x, y, blob.w, blob.h);
      if (blob.w < 2 || blob.h < 2) {
        continue;
      }
      gfx.fillStyle(palette.grenadeArc, alpha);
      gfx.fillRect(x, y, 1, 1);
    }
  }
}

function drop(x: number, y: number, fat: boolean): Blob {
  const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
  const speed = fat ? 60 + Math.random() * 100 : 130 + Math.random() * 190;
  const w = fat ? 2 + Math.floor(Math.random() * 2) : 1;
  const h = fat ? 2 : 1 + (Math.random() < 0.4 ? 1 : 0);
  const life = 400 + Math.random() * 280;
  const tone = tones[Math.floor(Math.random() * tones.length)] ?? palette.grass;
  return {
    x: x + Math.round((Math.random() - 0.5) * 8),
    y: y + Math.round((Math.random() - 0.65) * 10),
    vx: Math.cos(ang) * speed,
    vy: Math.sin(ang) * speed,
    w,
    h,
    color: tone,
    life,
    max: life,
  };
}
