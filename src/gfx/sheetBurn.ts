import Phaser from 'phaser';
import { pointHidden, type Cover } from '../cover';
import { palette } from '../palette';
import { fillDisc } from './fillDisc';

type Spot = { x: number; y: number };

type Seat = Spot & {
  due: number;
  salt: number;
};

type Burn = {
  id: number;
  /** Подошва листа. 0 — огонь не прячется за ближним корпусом. */
  sole: number;
  seats: Seat[];
};

type Wisp = {
  id: number;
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

const puffGap = 720;

/**
 * Несколько редких очагов на сломанном листе. У каждого свой короткий
 * язык и свой дым. Куча дома и печи сюда не входит.
 */
export class SheetBurn {
  private burns: Burn[] = [];
  private wisps: Wisp[] = [];
  private readonly scene: Phaser.Scene;
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, depth: number) {
    this.scene = scene;
    this.gfx = scene.add.graphics().setDepth(depth);
  }

  setDepth(depth: number): void {
    this.gfx.setDepth(depth);
  }

  /**
   * Зажечь точки или сдвинуть уже горящие. Повтор очаги не плодит.
   * sole — подошва листа: ближний корпус закрывает этот огонь.
   */
  light(id: number, spots: readonly Spot[], sole = 0): void {
    const found = this.burns.find((burn) => burn.id === id);
    if (found) {
      found.sole = sole;
      spots.forEach((spot, index) => {
        const seat = found.seats[index];
        if (!seat) {
          return;
        }
        seat.x = spot.x;
        seat.y = spot.y;
      });
      return;
    }
    const seats = spots.map((spot, index) => ({
      x: spot.x,
      y: spot.y,
      due: index * 240,
      salt: index * 2 + 1,
    }));
    this.burns.push({ id, sole, seats });
    for (const seat of seats) {
      this.puff(id, seat, 0.35);
    }
  }

  /** Погасить очаги. Дым этого костра тоже снимается. */
  out(id: number): void {
    this.burns = this.burns.filter((burn) => burn.id !== id);
    this.wisps = this.wisps.filter((wisp) => wisp.id !== id);
  }

  step(delta: number): void {
    const dt = delta / 1000;
    for (const burn of this.burns) {
      for (const seat of burn.seats) {
        seat.due += delta;
        while (seat.due >= puffGap) {
          seat.due -= puffGap;
          this.puff(burn.id, seat, 0);
        }
      }
    }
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

  /** covers — ближний корпус. Его подошва закрывает дальний огонь. */
  draw(covers: readonly Cover[] = []): void {
    const gfx = this.gfx;
    gfx.clear();
    const soleOf = new Map(this.burns.map((burn) => [burn.id, burn.sole]));
    for (const wisp of this.wisps) {
      const sole = soleOf.get(wisp.id) ?? 0;
      if (this.covered(wisp.x, wisp.y, sole, covers)) {
        continue;
      }
      const age = 1 - wisp.life / wisp.max;
      const fadeIn = age < 0.12 ? age / 0.12 : 1;
      const fadeOut = age > 0.55 ? (1 - age) / 0.45 : 1;
      const alpha = 0.5 * fadeIn * fadeOut;
      if (alpha <= 0) {
        continue;
      }
      const r = wisp.r + wisp.grow * age;
      fillDisc(gfx, wisp.x, wisp.y, r, wisp.tone, alpha);
      fillDisc(
        gfx,
        wisp.x,
        wisp.y - r * 0.42,
        r * 0.5,
        palette.cloudShade,
        alpha * 0.8,
      );
    }
    const tick = Math.floor(this.scene.time.now / 80);
    for (const burn of this.burns) {
      for (const seat of burn.seats) {
        if (this.covered(seat.x, seat.y, burn.sole, covers)) {
          continue;
        }
        this.lick(gfx, seat, tick);
      }
    }
  }

  private covered(
    x: number,
    y: number,
    sole: number,
    covers: readonly Cover[],
  ): boolean {
    if (sole <= 0 || covers.length === 0) {
      return false;
    }
    return pointHidden(x, y, sole, covers);
  }

  /** Короткий язык поверх дыма. Мелкая частица на листе не читалась. */
  private lick(
    gfx: Phaser.GameObjects.Graphics,
    seat: Seat,
    tick: number,
  ): void {
    const hop = (tick + seat.salt) % 3;
    const h = 6 + hop;
    const left = Math.round(seat.x) - 1;
    const base = Math.round(seat.y);
    gfx.fillStyle(0xe03808, 1);
    gfx.fillRect(left - 1, base - 2, 5, 2);
    gfx.fillStyle(palette.sparkAmber, 1);
    gfx.fillRect(left, base - h, 3, h);
    gfx.fillStyle(palette.spark, 1);
    gfx.fillRect(left + (hop === 2 ? 1 : 0), base - h - 2, 2, 3);
    gfx.fillStyle(palette.sparkLite, 1);
    gfx.fillRect(left + 1, base - 4, 1, 2);
  }

  private puff(id: number, seat: Spot, age: number): void {
    const life = 1400 + Math.random() * 600;
    const spent = age * life;
    if (spent >= life - 40) {
      return;
    }
    const wisp: Wisp = {
      id,
      x: seat.x + (Math.random() - 0.5) * 4,
      y: seat.y - 2,
      vx: (Math.random() - 0.5) * 8,
      vy: -14 - Math.random() * 10,
      r: 3.5,
      grow: 7,
      life: life - spent,
      max: life,
      tone: smokeTones[Math.floor(Math.random() * smokeTones.length)]!,
    };
    if (spent > 0) {
      const dt = spent / 1000;
      wisp.x += wisp.vx * dt;
      wisp.y += wisp.vy * dt;
    }
    this.wisps.push(wisp);
  }
}
