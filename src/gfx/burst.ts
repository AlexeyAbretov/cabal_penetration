import Phaser from 'phaser';
import { playBurstSound } from './shotSound';

/**
 * Лента разрыва: 16 кадров 102×85.
 * В исходном ролике кадр держится 71 мс.
 * Снаряд танка, ракеты вертолёта и босса, бомбы.
 */
export const burstSheet = {
  key: 'tank-shell-burst',
  url: 'assets/enemies/tank/shooting/tank-shell-explosion.png',
  frameWidth: 102,
  frameHeight: 85,
  frames: 16,
  anim: 'tank-shell-burst',
  frameRate: 14,
} as const;

/** Вспышка попадания: снаряд, ракета и бомба. */
export function playBurst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  depth = 4.6,
  scale = 1,
): void {
  playBurstSound(scene);
  if (!scene.textures.exists(burstSheet.key)) {
    return;
  }
  scene.textures
    .get(burstSheet.key)
    .setFilter(Phaser.Textures.FilterMode.NEAREST);
  if (!scene.anims.exists(burstSheet.anim)) {
    scene.anims.create({
      key: burstSheet.anim,
      frames: scene.anims.generateFrameNumbers(burstSheet.key, {
        start: 0,
        end: burstSheet.frames - 1,
      }),
      frameRate: burstSheet.frameRate,
      repeat: 0,
    });
  }
  const boom = scene.add.sprite(x, y, burstSheet.key);
  boom.setOrigin(0.5, 0.5);
  boom.setScale(scale);
  boom.setDepth(depth);
  boom.play(burstSheet.anim);
  boom.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
    boom.destroy();
  });
}
