import Phaser from 'phaser';
import type { GroundAt } from '../ground';
import type { HpPhase } from '../fieldSnapshot';
import type { HouseMark } from '../types/index';
import type { Cover, ShotFace } from '../cover';
import type { FrameLayout } from '../layout';
import type { Debris } from './debris';
import { hangarScrapHeight, isHangarKind, scrapHeight } from './buildings';
import { RectFacadeBuildings, type RectFacadeUnit } from './facadeBuilding';
import { houseRectSpec } from './rectFacades';
import { RuinFire } from './ruinFire';

/**
 * Дома картинки. Очередь колет, четыре гранаты роняют.
 * Обрушение — доля из списка картинки. Лом с дымом и огнём.
 */
export class Houses {
  private readonly host: RectFacadeBuildings<HouseMark>;
  private readonly fire: RuinFire;
  private readonly scene: Phaser.Scene;

  constructor(
    scene: Phaser.Scene,
    marks: readonly HouseMark[],
    field: Phaser.GameObjects.Container,
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.fire = new RuinFire(scene, 1.18);
    this.host = new RectFacadeBuildings(
      scene,
      marks,
      field,
      at,
      debris,
      onBreak,
      houseRectSpec({
        scene,
        fire: this.fire,
        ignite: (unit) => this.ignite(unit),
      }),
    );
  }

  note(): HpPhase[] {
    return this.host.note();
  }

  recall(data: unknown): void {
    this.host.recall(data);
  }

  place(view: FrameLayout): void {
    this.host.place(view);
  }

  step(delta: number): void {
    this.host.step(delta);
  }

  faces(amount: number): ShotFace[] {
    return this.host.faces(amount);
  }

  shields(): Cover[] {
    return this.host.shields();
  }

  blast(x: number, y: number): void {
    this.host.blast(x, y);
  }

  draw(): void {
    this.host.draw();
  }

  fall(): void {
    this.host.fallRoot((index, root) => {
      this.scene.tweens.add({
        targets: root,
        y: root.y + 180,
        angle: index % 2 === 0 ? 10 : -8,
        duration: 680,
        delay: index * 100,
        ease: 'Quad.easeIn',
      });
    });
  }

  private ignite(unit: RectFacadeUnit<HouseMark>): void {
    const isHangar = isHangarKind(unit.mark.kind);
    const pile = isHangar ? hangarScrapHeight(unit.h) : scrapHeight(unit.h);
    const span = isHangar
      ? Math.max(20, unit.w * 0.62)
      : Math.max(16, unit.w * 0.46);
    this.fire.light(unit.id, unit.root.x, unit.root.y - pile * 0.56, span);
  }
}
