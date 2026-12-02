import Phaser from 'phaser';
import type { CasingKind } from '../guns';
import { CasingBase } from './CasingBase';
import { ShotgunCasing } from './ShotgunCasing';

export { casingDepth } from './CasingBase';
export { CasingBase } from './CasingBase';
export { ShotgunCasing } from './ShotgunCasing';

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
