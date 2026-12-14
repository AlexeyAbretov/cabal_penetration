import Phaser from 'phaser';
import type { Cover, ShotFace } from '../cover';
import type { Debris } from '../gfx/debris';
import type { GroundAt } from '../ground';
import type { FrameLayout } from '../layout';
import {
  drawDustClouds,
  spawnFacadeCollapseDust,
  tickDust,
  type DustPuff,
} from '../gfx/facadeBuilding';
import { paintSeat } from '../gfx/seat';
import { RuinFire } from '../gfx/ruinFire';
import { readRecord } from '../fieldSnapshot';
import {
  FieldDockHangar,
  loadDockHangarSheet,
  type DockHangarFx,
  type DockHangarMark,
  type DockHangarRow,
} from './dockHangar';

/**
 * Портовые ангары картинки. Один лист, yaw 180 его зеркалит.
 * Глубина уменьшает кадр. w и h задают пиксели у дорожки.
 * Трещины тремя стадиями от оставшейся жизни, как ангар 1-3.
 * Искры в точке удара.
 * Четыре гранаты игрока роняют. hp — попадания очереди до слома.
 * Чужая пуля, ракета и разрыв ангар не берут.
 * С firm пуля и граната не берут.
 * Слом как у ангара на поле: лист уходит вниз, пыль у подошвы.
 * Снизу остаётся остов, на нём огонь.
 * Пехоту закрывает плотный пиксель, целый и сломанный.
 * Прямую подошву закрывает земля картинки. smooth: false оставляет срез.
 * Пока лист оседает, земля подошву не закрывает.
 * Один бонус из списка картинки.
 */
export class DockHangars {
  private readonly items: FieldDockHangar[];
  private puffs: DustPuff[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly fire: RuinFire;
  private readonly seatGfx: Phaser.GameObjects.Graphics;
  private readonly dustGfx: Phaser.GameObjects.Graphics;
  private readonly at: GroundAt;

  constructor(
    scene: Phaser.Scene,
    marks: readonly DockHangarMark[],
    layer: Phaser.GameObjects.Container,
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.at = at;
    this.fire = new RuinFire(scene, 1.18);
    // После поля (1), до крон (1.2). Дети поля глубиной не сортируются.
    this.seatGfx = scene.add.graphics().setDepth(1.08);
    this.dustGfx = scene.add.graphics().setDepth(1.16);
    const fx: DockHangarFx = {
      onBreak,
      spark: (x, y, heavy) => {
        debris.burst(x, y, 'spark', heavy, 'field');
      },
      dust: (left, right, bottom, width) => {
        spawnFacadeCollapseDust(this.puffs, left, right, bottom, width);
      },
      fire: this.fire,
    };
    this.items = marks.map(
      (mark, index) => new FieldDockHangar(scene, index, mark, layer, fx),
    );
  }

  static load(scene: Phaser.Scene): void {
    loadDockHangarSheet(scene);
  }

  note(): DockHangarRow[] {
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
    this.puffs = tickDust(this.puffs, delta);
    this.fire.step(delta);
  }

  /**
   * Пустой угол холста пулю игрока не берёт.
   * Выстрел врага ангар не колет.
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
   * Граната игрока снимает долю жизни, если металл входит в круг.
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
    if (view) {
      for (const box of this.items) {
        const image = box.image;
        if (
          !box.sits() ||
          !box.smooth ||
          !image.visible ||
          image.displayHeight < 1
        ) {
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
    drawDustClouds(this.dustGfx, this.puffs);
    this.fire.draw();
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
}
