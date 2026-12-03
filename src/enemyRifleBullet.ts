import Phaser from 'phaser';

/** Автоматная пуля врага. Нос влево, как у снаряда танка. */
export const enemyRifleBullet = {
  key: 'enemy-rifle-bullet',
  width: 28,
  height: 10,
} as const;

/** Латунь, ствол, бортик гильзы у основания. */
const jacket = 0x6e5a42;
const copper = 0xc9923c;
const tip = 0xf0d080;
const shine = 0xa8a8b0;
const shadow = 0x383840;
const rim = 0x8a7048;

export function ensureEnemyRifleBullet(scene: Phaser.Scene): void {
  if (scene.textures.exists(enemyRifleBullet.key)) {
    return;
  }
  const g = scene.add.graphics();
  const { width, height } = enemyRifleBullet;
  const mid = Math.floor(height / 2);

  g.fillStyle(shadow, 1);
  g.fillRect(0, mid, width - 1, height - mid);

  g.fillStyle(jacket, 1);
  g.fillRect(2, 1, width - 4, height - 2);

  g.fillStyle(shine, 1);
  g.fillRect(3, 1, width - 6, 1);

  g.fillStyle(copper, 1);
  g.fillRect(0, 1, 3, height - 2);
  g.fillRect(1, 0, 2, 1);
  g.fillRect(1, height - 1, 2, 1);

  g.fillStyle(tip, 1);
  g.fillRect(0, mid - 1, 1, 3);

  g.fillStyle(rim, 1);
  g.fillRect(width - 2, 0, 2, height);

  g.generateTexture(enemyRifleBullet.key, width, height);
  g.destroy();
  scene.textures
    .get(enemyRifleBullet.key)
    .setFilter(Phaser.Textures.FilterMode.NEAREST);
}
