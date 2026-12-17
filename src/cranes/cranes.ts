import Phaser from 'phaser';
import type { Cover, ShotFace } from '../cover';
import type { Debris } from '../gfx/debris';
import type { FrameLayout } from '../layout';
import { blit } from '../gfx/blit';
import { cropCell, fling, sheetPixels } from '../gfx/sheetCell';
import { readRecord } from '../fieldSnapshot';
import {
  FieldCrane,
  loadCraneSheets,
  type CraneFx,
  type CraneMark,
  type CraneRow,
} from './crane';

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
 * Краны картинки. Два вида: фронт и лёгкий разворот вправо.
 * yaw 180 зеркалит лист, стрела смотрит влево.
 * Глубина уменьшает кадр. w и h задают пиксели у дорожки.
 * Очередь колет: трещина, вмятина и искры.
 * Граната снимает сразу. hp — попадания до слома.
 * С firm пуля и граната не берут.
 * Слом режет верх на куски. Нижняя доля остаётся, подошва не прыгает.
 * Дыр, огня, дыма и взрыва нет.
 * Пехоту закрывает плотный пиксель, целый и сломанный.
 * Один бонус из списка картинки.
 */
export class Cranes {
  private readonly items: FieldCrane[];
  private shards: Shard[] = [];
  private shardSeq = 0;
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;

  constructor(
    scene: Phaser.Scene,
    marks: readonly CraneMark[],
    layer: Phaser.GameObjects.Container,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    const fx: CraneFx = {
      onBreak,
      spark: (x, y, heavy) => {
        debris.burst(x, y, 'spark', heavy, 'field');
      },
      shatter: (key, left, top, w, h, remains) => {
        this.shatter(key, left, top, w, h, remains);
      },
    };
    this.items = marks.map(
      (mark, index) => new FieldCrane(scene, index, mark, layer, fx),
    );
  }

  static load(scene: Phaser.Scene): void {
    loadCraneSheets(scene);
  }

  note(): CraneRow[] {
    return this.items.map((crane) => crane.note());
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const crane = this.items[index];
      const row = readRecord(item);
      if (!crane || !row) {
        return;
      }
      crane.recall(row);
    });
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(delta: number): void {
    for (const crane of this.items) {
      crane.step(delta);
    }
    this.tickShards(delta);
  }

  /** Пустой угол холста пулю не берёт. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const crane of this.items) {
      const face = crane.face(amount);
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
    for (const crane of this.items) {
      const cover = crane.shield();
      if (cover) {
        out.push(cover);
      }
    }
    return out;
  }

  /** Разрыв снимает кран, чьё дерево входит в круг. */
  blast(x: number, y: number): void {
    for (const crane of this.items) {
      crane.blast(x, y);
    }
  }

  private place(): void {
    const field = this.view?.field;
    if (!field) {
      return;
    }
    for (const crane of this.items) {
      crane.place(field);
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
        const piece = `crane-shard-${this.shardSeq}`;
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
