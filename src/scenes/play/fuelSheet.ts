import Phaser from 'phaser';

/** Железная бочка. Лист своими пикселями, глубина его не уменьшает. */
export const fuelBarrelSheet = {
  key: 'fuel-barrel',
  url: 'assets/barrels/fuel-barrel.png',
} as const;

export function loadFuelBarrel(scene: Phaser.Scene): void {
  scene.load.image(fuelBarrelSheet.key, fuelBarrelSheet.url);
}
