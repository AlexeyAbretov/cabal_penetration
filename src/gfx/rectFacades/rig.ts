import Phaser from 'phaser';
import type { GroundAt } from '../../ground';
import type { HpPhase } from '../../fieldSnapshot';
import type { ArchMark, StairMark, StatueMark } from '../../types/index';
import type { Cover, ShotFace } from '../../cover';
import type { FrameLayout } from '../../layout';
import type { Debris } from '../debris';
import {
  RectFacadeBuildings,
  type RectFacadeMark,
  type RectFacadeSpec,
} from '../facadeBuilding';
import { archRectSpec, stairRectSpec, statueRectSpec } from './specs';

/**
 * Прямоугольный фасад на общем каркасе: делегат note/recall/place/бой.
 */
export class RectFacadeRig<M extends RectFacadeMark> {
  private readonly host: RectFacadeBuildings<M>;

  constructor(
    scene: Phaser.Scene,
    marks: readonly M[],
    field: Phaser.GameObjects.Container,
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
    spec: RectFacadeSpec<M>,
  ) {
    this.host = new RectFacadeBuildings(
      scene,
      marks,
      field,
      at,
      debris,
      onBreak,
      spec,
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
}

export type StairFacadeRig = RectFacadeRig<StairMark>;
export type ArchFacadeRig = RectFacadeRig<ArchMark>;
export type StatueFacadeRig = RectFacadeRig<StatueMark>;

export function stairFacadeRig(
  scene: Phaser.Scene,
  marks: readonly StairMark[],
  field: Phaser.GameObjects.Container,
  at: GroundAt,
  debris: Debris,
  onBreak: (score: number, rx: number, ry: number) => void,
): StairFacadeRig {
  return new RectFacadeRig(
    scene,
    marks,
    field,
    at,
    debris,
    onBreak,
    stairRectSpec(),
  );
}

export function archFacadeRig(
  scene: Phaser.Scene,
  marks: readonly ArchMark[],
  field: Phaser.GameObjects.Container,
  at: GroundAt,
  debris: Debris,
  onBreak: (score: number, rx: number, ry: number) => void,
): ArchFacadeRig {
  return new RectFacadeRig(
    scene,
    marks,
    field,
    at,
    debris,
    onBreak,
    archRectSpec(),
  );
}

export function statueFacadeRig(
  scene: Phaser.Scene,
  marks: readonly StatueMark[],
  field: Phaser.GameObjects.Container,
  at: GroundAt,
  debris: Debris,
  onBreak: (score: number, rx: number, ry: number) => void,
): StatueFacadeRig {
  return new RectFacadeRig(
    scene,
    marks,
    field,
    at,
    debris,
    onBreak,
    statueRectSpec(),
  );
}
