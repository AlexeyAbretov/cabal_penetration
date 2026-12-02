import Phaser from 'phaser';
import type { GroundAt } from '../ground';
import { kiln as kilnStats } from '../constants';
import type { HpPhase } from '../fieldSnapshot';
import type { KilnMark } from '../types/index';
import type { Cover, ShotFace } from '../cover';
import type { FrameLayout } from '../layout';
import type { Debris } from './debris';
import { DomeFacadeBuildings, type DomeUnit } from './facadeBuilding';
import { kilnDomeSpec } from './fieldFacades';
import { RuinFire } from './ruinFire';

/**
 * Печи картинки. Очередь колет, четыре гранаты роняют.
 * Лом с дымом и огнём на куче.
 */
export class Kilns {
  private readonly host: DomeFacadeBuildings<KilnMark>;
  private readonly fire: RuinFire;
  private readonly scene: Phaser.Scene;

  constructor(
    scene: Phaser.Scene,
    marks: readonly KilnMark[],
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.fire = new RuinFire(scene, 0.66);
    this.host = new DomeFacadeBuildings(
      scene,
      marks,
      at,
      debris,
      onBreak,
      kilnDomeSpec({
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

  private ignite(unit: DomeUnit<KilnMark>): void {
    const pile = Math.max(8, Math.round(unit.h * kilnStats.scrap));
    this.fire.light(
      unit.id,
      unit.root.x,
      unit.root.y - pile * 0.62,
      Math.max(14, unit.w * 0.42),
    );
  }
}
