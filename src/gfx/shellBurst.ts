import Phaser from 'phaser';
import { tankBurst } from '../tankSheet';
import { playRocketHit } from './heliRocket';

/** Вспышка снаряда танка. Её же играют ракеты вертолёта и бомбы. */
export function playShellBurst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  depth = 4.6,
  scale = 1,
): void {
  playRocketHit(scene);
  if (!scene.textures.exists(tankBurst.key)) {
    return;
  }
  scene.textures
    .get(tankBurst.key)
    .setFilter(Phaser.Textures.FilterMode.NEAREST);
  if (!scene.anims.exists(tankBurst.anim)) {
    scene.anims.create({
      key: tankBurst.anim,
      frames: scene.anims.generateFrameNumbers(tankBurst.key, {
        start: 0,
        end: tankBurst.frames - 1,
      }),
      frameRate: tankBurst.frameRate,
      repeat: 0,
    });
  }
  const boom = scene.add.sprite(x, y, tankBurst.key);
  boom.setOrigin(0.5, 0.5);
  boom.setScale(scale);
  boom.setDepth(depth);
  boom.play(tankBurst.anim);
  boom.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
    boom.destroy();
  });
}
