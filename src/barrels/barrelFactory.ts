import Phaser from 'phaser';
import { grenadeBoom } from '../constants';
import { effectLoudness } from '../soundVolume';
import { palette } from '../palette';
import type { Cover, ShotFace } from '../cover';
import { explosionSheet } from '../explosionSheet';
import type { FrameLayout } from '../layout';
import type { Debris } from '../gfx/debris';
import { blit } from '../gfx/blit';
import { Pix } from '../gfx/pix';
import { SheetBurn } from '../gfx/sheetBurn';
import type { BarrelMark } from './barrels.types';
import { readRecord } from '../fieldSnapshot';
import type { Barrel, BarrelFx, BarrelRow } from './barrel';
import { FuelBarrel } from './fuelBarrel';
import { IbcBarrel } from './ibcBarrel';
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

type Shard = {
  image: Phaser.GameObjects.Image;
  key: string;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  max: number;
};

const woods = [palette.wood, palette.woodLite, palette.woodDark] as const;

/**
 * Бочки картинки. Марка без kind — деревянная, kind fuel — топливная,
 * kind ibc — еврокуб.
 * Деревянная стоит своим рисунком и колется щепой.
 * Топливная и еврокуб берут лист своими пикселями: глубина его не уменьшает.
 * Очередь колет, граната снимает сразу.
 * У топлива искры, отверстие на каждое третье попадание и круг взрыва.
 * Сломанная бочка не пропадает: у дерева рваная нижняя половина,
 * у топлива нижняя половина. С обреза идут пламя и дым, как с остова.
 * Еврокуб режет верх на куски, каждый летит в свою сторону.
 * Нижняя доля остаётся. Холст тот же, низ не прыгает.
 * Пехоту закрывает плотный пиксель, целый и сломанный.
 * Один бонус из списка картинки.
 */
export class BarrelFactory {
  private readonly items: Barrel[];
  private chips: Chip[] = [];
  private booms: Boom[] = [];
  private shards: Shard[] = [];
  private shardSeq = 0;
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
      shatter: (key, left, top, w, h, remains) => {
        this.shatter(key, left, top, w, h, remains);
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
    if (mark.kind === 'ibc') {
      return new IbcBarrel(this.scene, index, mark, layer, fx);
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
    this.tickShards(delta);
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

  /**
   * Верх режется клетками по 6 пикселей. Пустая клетка не летит.
   * Нижняя доля остаётся на листе и в куски не идёт.
   * Сторона — от середины верха, с разбросом, чтобы куски не шли строем.
   */
  private shatter(
    key: string,
    left: number,
    top: number,
    w: number,
    h: number,
    remains: number,
  ): void {
    const src = sheetPixels(this.scene, key);
    if (!src || w < 2 || h < 2) {
      return;
    }
    const cell = 6;
    const keep = Math.round(h * (1 - remains));
    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(keep / cell);
    const cx = left + w / 2;
    const cy = top + keep / 2;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = col * cell;
        const y = row * cell;
        const cw = Math.min(cell, w - x);
        const ch = Math.min(cell, keep - y, h - y);
        const pix = cropCell(src, x, y, cw, ch);
        if (!pix) {
          continue;
        }
        const piece = `ibc-shard-${this.shardSeq}`;
        this.shardSeq += 1;
        blit(this.scene, piece, pix);
        const px = left + x + cw / 2;
        const py = top + y + ch / 2;
        const kick = fling(px - cx, py - cy);
        const life = 520 + Math.random() * 260;
        const image = this.scene.add
          .image(px, py, piece)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(cw, ch)
          .setDepth(3.3);
        this.shards.push({
          image,
          key: piece,
          vx: kick.vx,
          vy: kick.vy,
          spin: (Math.random() < 0.5 ? -1 : 1) * (200 + Math.random() * 280),
          life,
          max: life,
        });
      }
    }
  }

  private tickShards(delta: number): void {
    const dt = delta / 1000;
    const next: Shard[] = [];
    for (const shard of this.shards) {
      shard.life -= delta;
      if (shard.life <= 0) {
        shard.image.destroy();
        this.scene.textures.remove(shard.key);
        continue;
      }
      shard.vy += 780 * dt;
      shard.image.x += shard.vx * dt;
      shard.image.y += shard.vy * dt;
      shard.image.angle += shard.spin * dt;
      const k = shard.life / shard.max;
      shard.image.setAlpha(k > 0.4 ? 1 : k / 0.4);
      next.push(shard);
    }
    this.shards = next;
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
    this.scene.sound.play(grenadeBoom.key, {
      volume: effectLoudness(grenadeBoom.key, grenadeBoom.volume),
    });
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

function sheetPixels(scene: Phaser.Scene, key: string): ImageData | null {
  if (!scene.textures.exists(key)) {
    return null;
  }
  const image = scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
  if (typeof image.getContext !== 'function') {
    return null;
  }
  const ctx = image.getContext('2d');
  if (!ctx || image.width < 2 || image.height < 2) {
    return null;
  }
  return ctx.getImageData(0, 0, image.width, image.height);
}

/** Клетка листа. Почти пустая в полёт не идёт. */
function cropCell(
  src: ImageData,
  x: number,
  y: number,
  w: number,
  h: number,
): Pix | null {
  if (w < 1 || h < 1 || x + w > src.width || y + h > src.height) {
    return null;
  }
  const pix = new Pix(w, h);
  let solid = 0;
  const row = src.width * 4;
  for (let yy = 0; yy < h; yy += 1) {
    for (let xx = 0; xx < w; xx += 1) {
      const from = (y + yy) * row + (x + xx) * 4;
      const i = (yy * w + xx) * 4;
      pix.data[i] = src.data[from] ?? 0;
      pix.data[i + 1] = src.data[from + 1] ?? 0;
      pix.data[i + 2] = src.data[from + 2] ?? 0;
      pix.data[i + 3] = src.data[from + 3] ?? 0;
      if ((src.data[from + 3] ?? 0) > 20) {
        solid += 1;
      }
    }
  }
  if (solid < 4) {
    return null;
  }
  return pix;
}

/** Скорость от середины. Середина берёт случайный угол, край — свой. */
function fling(dx: number, dy: number): { vx: number; vy: number } {
  const reach = Math.hypot(dx, dy);
  let ang = reach < 3 ? Math.random() * Math.PI * 2 : Math.atan2(dy, dx);
  ang += (Math.random() - 0.5) * 0.8;
  const kick = 120 + Math.random() * 160;
  return {
    vx: Math.cos(ang) * kick,
    vy: Math.sin(ang) * kick - 50 - Math.random() * 90,
  };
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
