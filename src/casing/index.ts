import Phaser from 'phaser';
import { type CasingKind } from '../guns/types';
import { Casing } from './casing';
import { ShotgunCasing } from './shotgun';

export { casingDepth } from './casing';
export { Casing } from './casing';
export { ShotgunCasing } from './shotgun';

const kinds: Record<CasingKind, Casing> = {
  rifle: new Casing(),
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
