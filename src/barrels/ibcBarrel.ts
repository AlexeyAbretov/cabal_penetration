import Phaser from 'phaser';
import type { BarrelFx } from './barrel';
import type { BarrelMark } from './barrels.types';
import {
  LiquidBarrel,
  type BarrelSheet,
  type LiquidTune,
} from './liquidBarrel';

/**
 * Еврокуб. Лист 36×36 своими пикселями: глубина его не уменьшает.
 * Очередь колет, граната снимает сразу.
 * Слом разносит верх кусками в разные стороны.
 * Нижняя доля остаётся, подошва на том же пикселе.
 */
export class IbcBarrel extends LiquidBarrel {
  /** Еврокуб. Кадр 36×36, глубина его не уменьшает. */
  static readonly sheet: BarrelSheet = {
    key: 'ibc-barrel',
    url: 'assets/barrels/ibc-barrel.png',
  };

  static readonly tune: LiquidTune = {
    sheet: IbcBarrel.sheet.key,
    prefix: 'ibc-skin',
    hp: 6,
    score: 500,
    end: 'shatter',
    /** Нижняя доля листа. Поддон и низ клетки. */
    remains: 0.35,
  };

  static load(scene: Phaser.Scene): void {
    scene.load.image(IbcBarrel.sheet.key, IbcBarrel.sheet.url);
  }

  constructor(
    scene: Phaser.Scene,
    index: number,
    mark: BarrelMark,
    layer: Phaser.GameObjects.Container,
    fx: BarrelFx,
  ) {
    super(scene, index, mark, layer, fx, IbcBarrel.tune);
  }
}
