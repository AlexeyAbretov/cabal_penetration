import Phaser from 'phaser';
import { palette } from '../palette';
import { fillDisc } from './fillDisc';

type Mount = {
  id: number;
  x: number;
  y: number;
  heading: -1 | 1;
};

type Spout = Mount & { due: number };

type Wisp = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  grow: number;
  life: number;
  max: number;
  tone: number;
};

const smokeTones = [
  palette.smoke,
  palette.mount,
  palette.cloudShade,
  palette.mountFar,
] as const;

const puffGap = 130;

/**
 * Клубы из трубы на корме, пока едут танк и БТР.
 * Дрейф назад относительно хода и чуть вниз.
 */
export class ArmorExhaust {
  private spouts: Spout[] = [];
  private wisps: Wisp[] = [];
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, depth: number) {
    this.gfx = scene.add.graphics().setDepth(depth);
  }

  follow(delta: number, frozen: boolean, mounts: readonly Mount[]): void {
    const live = new Set(mounts.map((mount) => mount.id));
    this.spouts = this.spouts.filter((spout) => live.has(spout.id));
    for (const mount of mounts) {
      let spout = this.spouts.find((row) => row.id === mount.id);
      if (!spout) {
        spout = { ...mount, due: 0 };
        this.spouts.push(spout);
      } else {
        spout.x = mount.x;
        spout.y = mount.y;
        spout.heading = mount.heading;
      }
      if (frozen) {
        continue;
      }
      spout.due += delta;
      while (spout.due >= puffGap) {
        spout.due -= puffGap;
        this.puff(spout);
      }
    }
    const dt = delta / 1000;
    const next: Wisp[] = [];
    for (const wisp of this.wisps) {
      wisp.life -= delta;
      if (wisp.life <= 0) {
        continue;
      }
      wisp.x += wisp.vx * dt;
      wisp.y += wisp.vy * dt;
      next.push(wisp);
    }
    this.wisps = next;
  }

  draw(): void {
    const gfx = this.gfx;
    gfx.clear();
    for (const wisp of this.wisps) {
      const age = 1 - wisp.life / wisp.max;
      const fadeIn = age < 0.1 ? age / 0.1 : 1;
      const fadeOut = age > 0.5 ? (1 - age) / 0.5 : 1;
      const alpha = 0.42 * fadeIn * fadeOut;
      if (alpha <= 0) {
        continue;
      }
      const r = wisp.r + wisp.grow * age;
      fillDisc(gfx, wisp.x, wisp.y, r, wisp.tone, alpha, 1.2);
      fillDisc(
        gfx,
        wisp.x,
        wisp.y + r * 0.25,
        r * 0.55,
        palette.cloudShade,
        alpha * 0.75,
        1.2,
      );
    }
  }

  private puff(spout: Spout): void {
    const back = -spout.heading;
    const life = 720 + Math.random() * 380;
    this.wisps.push({
      x: spout.x + (Math.random() - 0.5) * 3,
      y: spout.y + (Math.random() - 0.5) * 2,
      vx: back * (22 + Math.random() * 14),
      vy: 16 + Math.random() * 12,
      r: 2.2,
      grow: 4.5,
      life,
      max: life,
      tone: smokeTones[Math.floor(Math.random() * smokeTones.length)]!,
    });
  }
}
