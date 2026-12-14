import Phaser from 'phaser';
import type { Cover, ShotFace } from '../cover';
import type { Debris } from '../gfx/debris';
import type { GroundAt } from '../ground';
import type { FrameLayout } from '../layout';
import { blit } from '../gfx/blit';
import { paintSeat } from '../gfx/seat';
import { cropCell, fling, sheetPixels } from '../gfx/sheetCell';
import { readRecord } from '../fieldSnapshot';
import {
  FieldContainer,
  loadContainerSheets,
  type ContainerFx,
  type ContainerMark,
  type ContainerRow,
} from './container';

type Shard = {
  image: Phaser.GameObjects.Image;
  key: string;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  max: number;
};

/**
 * Контейнеры картинки. Два поворота, у каждого четыре листа.
 * Глубина уменьшает кадр. w и h задают пиксели у дорожки.
 * Очередь игрока колет: трещина, вмятина и искры.
 * Граната игрока снимает сразу. hp — попадания до слома.
 * Чужая пуля, ракета и разрыв контейнер не берут.
 * С firm пуля и граната не берут.
 * Слом режет верх на куски. Нижняя доля остаётся, подошва не прыгает.
 * Дыр, огня, дыма и взрыва нет.
 * Пехоту закрывает плотный пиксель, целый и сломанный.
 * Прямую подошву закрывает земля картинки. smooth: false оставляет срез.
 * Один бонус из списка картинки.
 */
export class Containers {
  private readonly items: FieldContainer[];
  private shards: Shard[] = [];
  private shardSeq = 0;
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly seatGfx: Phaser.GameObjects.Graphics;
  private readonly at: GroundAt;

  constructor(
    scene: Phaser.Scene,
    marks: readonly ContainerMark[],
    layer: Phaser.GameObjects.Container,
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.at = at;
    // После поля (1), до крон (1.2). Дети поля глубиной не сортируются.
    this.seatGfx = scene.add.graphics().setDepth(1.08);
    const fx: ContainerFx = {
      onBreak,
      spark: (x, y, heavy) => {
        debris.burst(x, y, 'spark', heavy, 'field');
      },
      shatter: (key, left, top, w, h, remains) => {
        this.shatter(key, left, top, w, h, remains);
      },
    };
    this.items = marks.map(
      (mark, index) => new FieldContainer(scene, index, mark, layer, fx),
    );
  }

  static load(scene: Phaser.Scene): void {
    loadContainerSheets(scene);
  }

  note(): ContainerRow[] {
    return this.items.map((box) => box.note());
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const box = this.items[index];
      const row = readRecord(item);
      if (!box || !row) {
        return;
      }
      box.recall(row);
    });
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(delta: number): void {
    for (const box of this.items) {
      box.step(delta);
    }
    this.tickShards(delta);
  }

  /**
   * Пустой угол холста пулю игрока не берёт.
   * Выстрел врага контейнер не колет.
   */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const box of this.items) {
      const face = box.face(amount);
      if (face) {
        out.push(face);
      }
    }
    return out;
  }

  /**
   * Плотный пиксель закрывает пехоту за собой.
   * Сбитый верх и углы холста — нет.
   */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const box of this.items) {
      const cover = box.shield();
      if (cover) {
        out.push(cover);
      }
    }
    return out;
  }

  /**
   * Граната игрока снимает контейнер, чей металл входит в круг.
   * Разрыв врага сюда не приходит.
   */
  blast(x: number, y: number): void {
    for (const box of this.items) {
      box.blast(x, y);
    }
  }

  /**
   * Прямой низ листа закрывает та же земля, что под подошвой.
   * Перед кромкой — короткая рваная тень.
   */
  draw(): void {
    const gfx = this.seatGfx;
    gfx.clear();
    const view = this.view;
    if (!view) {
      return;
    }
    for (const box of this.items) {
      const image = box.image;
      if (!box.smooth || !image.visible || image.displayHeight < 1) {
        continue;
      }
      const lift = Math.max(6, Math.round(image.displayHeight * 0.2));
      paintSeat(
        gfx,
        this.scene,
        {
          x: image.x,
          y: image.y + image.displayHeight / 2,
          displayWidth: image.displayWidth,
          displayHeight: image.displayHeight,
          texture: image.texture,
        },
        view.field,
        view.track,
        3,
        { left: true, right: true, tuft: true },
        this.at,
        lift,
      );
    }
  }

  private place(): void {
    const field = this.view?.field;
    if (!field) {
      return;
    }
    for (const box of this.items) {
      box.place(field);
    }
  }

  /**
   * Верх режется клетками по 6 пикселей. Пустая клетка не летит.
   * Нижняя доля остаётся на листе и в куски не идёт.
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
        const piece = `container-shard-${this.shardSeq}`;
        this.shardSeq += 1;
        blit(this.scene, piece, pix);
        const px = left + x + cw / 2;
        const py = top + y + ch / 2;
        const kick = fling(px - cx, py - cy, 90, 140, 40, 80);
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
          spin: (Math.random() < 0.5 ? -1 : 1) * (160 + Math.random() * 220),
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
}
