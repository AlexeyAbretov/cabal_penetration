import Phaser from 'phaser';
import type { Debris } from './debris';
import { Generators, type GeneratorMark, type SheetRig } from './generators';

/** Подошва — доля опорного поля вниз от горизонта. */
export type ForkliftMark = GeneratorMark;

const sheet: SheetRig = {
  key: 'forklift',
  prefix: 'forklift',
  paint: false,
};

/**
 * Погрузчик площадки. Слом тот же, что у генератора.
 * Лист 112×64 своими пикселями, глубина его не уменьшает.
 * Очередь сыплет искры. Разрыв снимает сразу.
 * Слом рвёт верх на куски, остаются нижние 30%.
 * С обреза идут пламя и дым. Сломанный пулю не держит.
 */
export class Forklifts extends Generators {
  static load(scene: Phaser.Scene): void {
    scene.load.image(sheet.key, 'assets/forklift.png');
  }

  constructor(
    scene: Phaser.Scene,
    marks: readonly ForkliftMark[],
    field: Phaser.GameObjects.Container,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    super(scene, marks, field, debris, onBreak, sheet);
  }
}
