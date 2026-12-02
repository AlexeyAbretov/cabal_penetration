import Phaser from 'phaser';
import type { Cover, ShotFace } from '../cover';
import type { FrameLayout } from '../layout';
import type { Debris } from './debris';
import {
  SheetMetalRigs,
  sheetMetalSpec,
  type SheetMetalKind,
  type SheetMetalMark,
} from './sheetMetal';

/** Листовая техника на поле: генератор, погрузчик и другие виды по `kind`. */
export class SheetMetals {
  private readonly host: SheetMetalRigs;

  static load(scene: Phaser.Scene, kinds: Iterable<SheetMetalKind>): void {
    const seen = new Set<SheetMetalKind>();
    for (const kind of kinds) {
      if (seen.has(kind)) {
        continue;
      }
      seen.add(kind);
      SheetMetalRigs.loadSheet(scene, sheetMetalSpec(kind));
    }
  }

  constructor(
    scene: Phaser.Scene,
    marks: readonly SheetMetalMark[],
    field: Phaser.GameObjects.Container,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.host = new SheetMetalRigs(scene, marks, field, debris, onBreak);
  }

  note(): { hp: number; up: boolean }[] {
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

  draw(): void {
    this.host.draw();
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
}
