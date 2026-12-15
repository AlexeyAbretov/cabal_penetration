import Phaser from 'phaser';
import type { Cover, ShotFace } from '../cover';
import type { Debris } from '../gfx/debris';
import { WaterFountains } from '../gfx/waterFountain';
import type { FrameLayout } from '../layout';
import { readRecord } from '../fieldSnapshot';
import {
  FieldBoat,
  loadBoatSheets,
  type BoatFx,
  type BoatMark,
  type BoatRow,
} from './boat';

/**
 * Катера и корабли картинки. Два листа: сторожевой и корабль.
 * yaw 180 зеркалит, нос смотрит влево.
 * Глубина уменьшает кадр. w и h задают пиксели у дорожки.
 * Очередь колет: трещина, вмятина и искры.
 * Четыре гранаты игрока топят. hp — попадания до слома.
 * Чужая пуля, ракета и разрыв не берут.
 * С firm пуля и граната не берут.
 * Красная точка листа — ватерлиния. Ниже неё корпус под водой.
 * Слом ставит обломок. По корпусу идут разрывы.
 * Садится глубже, верх остаётся над водой.
 * У кромки в этот момент фонтан.
 * Пехоту закрывает плотный пиксель, пока лодка ещё видна.
 * Один бонус из списка картинки.
 */
export class Boats {
  private readonly items: FieldBoat[];
  private readonly fountains = new WaterFountains();
  private view: FrameLayout | null = null;
  private readonly splashGfx: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    marks: readonly BoatMark[],
    layer: Phaser.GameObjects.Container,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.splashGfx = scene.add.graphics().setDepth(1.12);
    const fx: BoatFx = {
      onBreak,
      spark: (x, y, heavy) => {
        debris.burst(x, y, 'spark', heavy, 'field');
      },
      splash: (x, y, scale) => {
        this.fountains.add(x, y, scale);
      },
    };
    this.items = marks.map(
      (mark, index) => new FieldBoat(scene, index, mark, layer, fx),
    );
  }

  static load(scene: Phaser.Scene): void {
    loadBoatSheets(scene);
  }

  note(): BoatRow[] {
    return this.items.map((boat) => boat.note());
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const boat = this.items[index];
      const row = readRecord(item);
      if (!boat || !row) {
        return;
      }
      boat.recall(row);
    });
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(delta: number): void {
    for (const boat of this.items) {
      boat.step(delta);
    }
    this.fountains.step(delta);
  }

  /**
   * Пустой угол холста пулю игрока не берёт.
   * Выстрел врага лодку не колет.
   */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const boat of this.items) {
      const face = boat.face(amount);
      if (face) {
        out.push(face);
      }
    }
    return out;
  }

  /**
   * Плотный пиксель закрывает пехоту за собой.
   * Ушедший под воду корпус — нет.
   */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const boat of this.items) {
      const cover = boat.shield();
      if (cover) {
        out.push(cover);
      }
    }
    return out;
  }

  /**
   * Граната игрока снимает долю жизни, если корпус входит в круг.
   * Разрыв врага сюда не приходит.
   */
  blast(x: number, y: number): void {
    for (const boat of this.items) {
      boat.blast(x, y);
    }
  }

  /** Фонтан у ватерлинии, пока обломок садится. */
  draw(): void {
    this.splashGfx.clear();
    if (!this.view) {
      return;
    }
    this.fountains.draw(this.splashGfx);
  }

  private place(): void {
    const field = this.view?.field;
    if (!field) {
      return;
    }
    for (const boat of this.items) {
      boat.place(field);
    }
  }
}
