import Phaser from 'phaser';
import { CasingBase } from './CasingBase';
import { ShotgunCasing } from './ShotgunCasing';

export { casingDepth } from './CasingBase';
export { CasingBase } from './CasingBase';
export { ShotgunCasing } from './ShotgunCasing';

/** Картинка гильзы: латунь автомата или красный дробовой корпус. */
export type CasingKind = 'rifle' | 'shell';

const kinds: Record<CasingKind, CasingBase> = {
  rifle: new CasingBase(),
  shell: new ShotgunCasing(),
};

export function ejectCasing(
  scene: Phaser.Scene,
  x: number,
  y: number,
  travel: number,
  depth: number,
  scale: number,
  heft: number,
  kind: CasingKind,
): void {
  kinds[kind].eject(scene, x, y, travel, depth, scale, heft);
}
