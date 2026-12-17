import Phaser from 'phaser';
import type { GroundAt } from '../ground';
import type { HpPhase } from '../fieldSnapshot';
import type { HouseMark } from '../types/index';
import type { Cover, ShotFace } from '../cover';
import type { FrameLayout } from '../layout';
import type { Debris } from './debris';
import {
  breaksLikeHangar,
  hangarScrapHeight,
  isHangarKind,
  scrapHeight,
} from './buildings';
import {
  RectFacadeBuildings,
  tweenFacadeFall,
  type RectFacadeUnit,
} from './facadeBuilding';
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
      tweenFacadeFall(this.scene, index, root);
    });
  }

  private ignite(unit: RectFacadeUnit<HouseMark>): void {
    const stump = breaksLikeHangar(unit.mark.kind);
    const pile = stump ? hangarScrapHeight(unit.h) : scrapHeight(unit.h);
    const span = stump
      ? Math.max(20, unit.w * 0.62)
      : Math.max(16, unit.w * 0.46);
    const side = unit.mark.kind === 'bungalow' && unit.mark.facing !== 'front';
    // Боковой остов низкий: пламя от среза и за спрайтом.
    const y = unit.root.y - pile * (side ? 1 : 0.56);
    const layer = flameLayer(unit, side);
    this.fire.light(unit.id, unit.root.x, y, span, layer);
  }
}

/**
 * Огонь у подошвы. Боковое бунгало прячет пламя за низким остовом.
 * Фасад и ангар держат его чуть впереди спрайта: ангар стоит
 * в одном ряду с ящиками, и общий слой 1.18 оказался бы за листом.
 */
function flameLayer(
  unit: RectFacadeUnit<HouseMark>,
  side: boolean,
): number | undefined {
  if (unit.mark.kind !== 'bungalow' && !isHangarKind(unit.mark.kind)) {
    return undefined;
  }
  const gap = 0.0004;
  return unit.root.depth + (side ? -gap : gap);
}
