import Phaser from 'phaser';
import type { BarrelFx } from './barrel';
import type { BarrelMark } from './barrels.types';
import {
  LiquidBarrel,
  type BarrelSheet,
  type LiquidTune,
} from './liquidBarrel';

/**
 * Топливная бочка. Лист своими пикселями: глубина его не уменьшает.
 * Искры, отверстие на каждое третье попадание и круг взрыва.
 * Сломанная оставляет нижнюю половину. С обреза идут пламя и дым.
 */
export class FuelBarrel extends LiquidBarrel {
  /** Железная бочка. Кадр 32×40, глубина его не уменьшает. */
  static readonly sheet: BarrelSheet = {
    key: 'fuel-barrel',
    url: 'assets/barrels/fuel-barrel.png',
  };

  static readonly tune: LiquidTune = {
    sheet: FuelBarrel.sheet.key,
    prefix: 'fuel-skin',
    hp: 6,
    score: 500,
    end: 'burn',
    holeEvery: 3,
    remains: 0.5,
  };

  static load(scene: Phaser.Scene): void {
    scene.load.image(FuelBarrel.sheet.key, FuelBarrel.sheet.url);
  }

  constructor(
    scene: Phaser.Scene,
    index: number,
    mark: BarrelMark,
    layer: Phaser.GameObjects.Container,
    fx: BarrelFx,
  ) {
    super(scene, index, mark, layer, fx, FuelBarrel.tune);
  }
}
