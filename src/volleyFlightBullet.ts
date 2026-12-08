import Phaser from 'phaser';
import { volley } from './constants';
import { palette } from './palette';

/**
 * Пуля винтовочного залпа в полёте: пехота и БТР. Нос влево, один тон.
 * Базовый размер — volley.length × volley.thickness (12×5).
 */
export const volleyFlightBullet = {
  key: volley.bulletKey,
  width: 12,
  height: 5,
} as const;

export function ensureVolleyFlightBullet(scene: Phaser.Scene): void {
  if (scene.textures.exists(volleyFlightBullet.key)) {
    return;
  }
  const g = scene.add.graphics();
  const { width, height } = volleyFlightBullet;
  const mid = Math.floor(height / 2);

  g.fillStyle(palette.volleyBullet, 1);
  g.fillRect(2, 0, width - 2, height);
  g.fillRect(1, 1, 1, height - 2);
  g.fillRect(0, mid, 1, 1);

  g.generateTexture(volleyFlightBullet.key, width, height);
  g.destroy();
  scene.textures
    .get(volleyFlightBullet.key)
    .setFilter(Phaser.Textures.FilterMode.NEAREST);
}
