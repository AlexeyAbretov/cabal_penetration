import Phaser from 'phaser';
import { grenadeBoom, palette } from '../constants';
import type { Cover, ShotFace } from '../cover';
import { explosionSheet } from '../explosionSheet';
import type { FrameLayout } from '../layout';
import type { Debris } from '../gfx/debris';
import { SheetBurn } from '../gfx/sheetBurn';
import type { BarrelMark } from './barrels.types';
import {
  readRecord,
  type Barrel,
  type BarrelFx,
  type BarrelRow,
} from './barrel';
import { FuelBarrel } from './fuelBarrel';
import { WoodBarrel } from './woodBarrel';

type Chip = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: number;
  life: number;
  max: number;
  spin: boolean;
};

type Boom = {
  sprite: Phaser.GameObjects.Sprite;
  life: number;
};

const woods = [palette.wood, palette.woodLite, palette.woodDark] as const;

/**
 * Бочки картинки. Марка без kind — деревянная, kind fuel — топливная.
 * Деревянная стоит своим рисунком и колется щепой.
 * Топливная берёт лист своими пикселями: глубина его не уменьшает.
 * Очередь колет, граната снимает сразу.
 * У топлива искры, отверстие на каждое третье попадание и круг взрыва.
 * Сломанная не пропадает: у дерева рваная нижняя половина,
 * у топлива нижние 30%. С обреза идут пламя и дым, как с остова.
 * Холст тот же, низ не прыгает.
 * Пехоту закрывает плотный пиксель, целый и сломанный.
 * Один бонус из списка картинки.
 */
export class BarrelFactory {
  private readonly items: Barrel[];
  private chips: Chip[] = [];
  private booms: Boom[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly fire: SheetBurn;
  private readonly chipsGfx: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    marks: readonly BarrelMark[],
    layer: Phaser.GameObjects.Container,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.fire = new SheetBurn(scene, 1.2);
    this.chipsGfx = scene.add.graphics().setDepth(3.2);
    const fx: BarrelFx = {
      field: () => this.view?.field ?? null,
      onBreak,
      spawn: (x, y, power, planks, count) => {
        this.spawn(x, y, power, planks, count);
      },
      debris,
      fire: this.fire,
      boom: (x, y) => {
        this.boom(x, y);
      },
    };
    this.items = marks.map((mark, index) => this.make(index, mark, layer, fx));
  }

  private make(
    index: number,
    mark: BarrelMark,
    layer: Phaser.GameObjects.Container,
    fx: BarrelFx,
  ): Barrel {
    if (mark.kind === 'fuel') {
      return new FuelBarrel(this.scene, index, mark, layer, fx);
    }
    return new WoodBarrel(this.scene, index, mark, layer, fx);
  }

  note(): BarrelRow[] {
    return this.items.map((barrel) => barrel.note());
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const barrel = this.items[index];
      const row = readRecord(item);
      if (!barrel || !row) {
        return;
      }
      barrel.recall(row);
    });
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(delta: number): void {
    for (const barrel of this.items) {
      barrel.step(delta);
    }
    this.tickChips(delta);
    this.tickBooms(delta);
    this.fire.step(delta);
  }

  /**
   * Дерево бочки. Пустой угол холста пулю не берёт и дальний объект не
   * закрывает.
   */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const barrel of this.items) {
      const face = barrel.face(amount);
      if (face) {
        out.push(face);
      }
    }
    return out;
  }

  /**
   * Плотный пиксель бочки закрывает пехоту за собой. Сбитый верх и углы
   * холста — нет.
   */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const barrel of this.items) {
      const cover = barrel.shield();
      if (cover) {
        out.push(cover);
      }
    }
    return out;
  }

  /** Разрыв снимает бочку, чьё дерево входит в круг. */
  blast(x: number, y: number): void {
    for (const barrel of this.items) {
      barrel.blast(x, y);
    }
  }

  draw(): void {
    const gfx = this.chipsGfx;
    gfx.clear();
    for (const chip of this.chips) {
      const k = chip.life / chip.max;
      if (k <= 0) {
        continue;
      }
      const alpha = k > 0.4 ? 1 : k / 0.4;
      const spun =
        chip.spin && Math.floor((chip.max - chip.life) / 80) % 2 === 1;
      const w = spun ? chip.h : chip.w;
      const h = spun ? chip.w : chip.h;
      const x = Math.round(chip.x);
      const y = Math.round(chip.y);
      gfx.fillStyle(chip.color, alpha);
      gfx.fillRect(x, y, w, h);
      if (w >= 5 && h >= 2) {
        gfx.fillStyle(palette.woodLite, alpha);
        gfx.fillRect(x, y, w, 1);
      }
    }
    this.fire.draw();
  }

  private place(): void {
    const field = this.view?.field;
    if (!field) {
      return;
    }
    for (const barrel of this.items) {
      barrel.place(field);
    }
  }

  private boom(x: number, y: number): void {
    const sprite = this.scene.add
      .sprite(x, y, explosionSheet.key, 0)
      .setOrigin(explosionSheet.originX, explosionSheet.originY)
      .setScale(explosionSheet.scale)
      .setDepth(4.4);
    this.booms.push({ sprite, life: 0 });
    if (!this.scene.cache.audio.exists(grenadeBoom.key)) {
      return;
    }
    this.scene.sound.play(grenadeBoom.key);
  }

  private tickBooms(delta: number): void {
    const frameMs = explosionSheet.frameMs;
    const frames = explosionSheet.frames;
    this.booms = this.booms.filter((boom) => {
      boom.life += delta;
      const frame = Math.floor(boom.life / frameMs);
      if (frame >= frames) {
        boom.sprite.destroy();
        return false;
      }
      boom.sprite.setFrame(frame);
      return true;
    });
  }

  private tickChips(delta: number): void {
    const dt = delta / 1000;
    const next: Chip[] = [];
    for (const chip of this.chips) {
      chip.life -= delta;
      if (chip.life <= 0) {
        continue;
      }
      chip.vy += 920 * dt;
      chip.x += chip.vx * dt;
      chip.y += chip.vy * dt;
      next.push(chip);
    }
    this.chips = next;
  }

  private spawn(
    x: number,
    y: number,
    power: number,
    planks: number,
    count: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      this.chips.push(
        chip(
          x,
          y,
          dir * (70 + Math.random() * 140) * power,
          -(80 + Math.random() * 170) * power,
          2 + Math.floor(Math.random() * 3),
          1 + Math.floor(Math.random() * 2),
          woods[Math.floor(Math.random() * woods.length)]!,
          400 + Math.random() * 240,
          true,
        ),
      );
    }
    for (let i = 0; i < planks; i += 1) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      this.chips.push(
        chip(
          x,
          y,
          dir * (40 + Math.random() * 90) * power,
          -(50 + Math.random() * 120) * power,
          6 + Math.floor(Math.random() * 4),
          2,
          palette.wood,
          520 + Math.random() * 200,
          true,
        ),
      );
    }
  }
}

function chip(
  x: number,
  y: number,
  vx: number,
  vy: number,
  w: number,
  h: number,
  color: number,
  life: number,
  spin: boolean,
): Chip {
  return {
    x: x - w / 2,
    y: y - h / 2,
    vx,
    vy,
    w,
    h,
    color,
    life,
    max: life,
    spin,
  };
}
