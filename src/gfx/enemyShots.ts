/**
 * Общий выстрел техники. Ракета — у вертолёта, самолёта и босса.
 * Записи: пуск ракеты, снаряд танка, пуля БТР, разрыв.
 */
import Phaser from 'phaser';
import { btrShot, rocketHit, rocketShot, tankShot } from '../constants';

export const heliRocketTex = 'heli-rocket';
export const heliRocketSmokeTex = 'heli-rocket-smoke';

const frameW = 26;
const frameH = 10;

export const heliRocketSpriteScale = 0.7 as const;

/** Текстура как Rocket в tank-penetration. Нос справа. */
export function ensureHeliRocket(scene: Phaser.Scene): void {
  if (!scene.textures.exists(heliRocketTex)) {
    const g = scene.add.graphics();
    g.fillStyle(0x2a3224, 1);
    g.fillTriangle(1, 1, 9, 5, 1, 4);
    g.fillTriangle(1, 9, 9, 5, 1, 6);
    g.fillStyle(0x4a5340, 1);
    g.fillRoundedRect(6, 2, 14, 6, 2);
    g.fillStyle(0xc4a060, 1);
    g.fillRect(8, 3, 3, 4);
    g.fillStyle(0xe8dcc0, 1);
    g.fillTriangle(16, 2, 25, 5, 16, 8);
    g.fillStyle(0xfff2c8, 1);
    g.fillRect(20, 4, 3, 2);
    g.fillStyle(0xff6a18, 1);
    g.fillCircle(4, 5, 2);
    g.fillStyle(0xffe080, 1);
    g.fillCircle(5, 5, 1);
    g.generateTexture(heliRocketTex, frameW, frameH);
    g.destroy();
    scene.textures
      .get(heliRocketTex)
      .setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  if (!scene.textures.exists(heliRocketSmokeTex)) {
    const g = scene.add.graphics();
    g.fillStyle(0xffffff, 0.18);
    g.fillCircle(16, 16, 15);
    g.fillStyle(0xffffff, 0.4);
    g.fillCircle(16, 16, 9);
    g.fillStyle(0xffffff, 0.75);
    g.fillCircle(16, 16, 4);
    g.generateTexture(heliRocketSmokeTex, 32, 32);
    g.destroy();
  }
}

export function spawnHeliRocketSmoke(
  scene: Phaser.Scene,
): Phaser.GameObjects.Particles.ParticleEmitter {
  return scene.add.particles(0, 0, heliRocketSmokeTex, {
    lifespan: { min: 380, max: 820 },
    speed: { min: 10, max: 32 },
    angle: { min: 0, max: 360 },
    scale: { start: 0.5, end: 1.45 },
    alpha: { start: 0.88, end: 0 },
    color: [0xffd0a0, 0xd8d0c4, 0x585450],
    frequency: -1,
    emitting: false,
  });
}

export function puffHeliRocketSmoke(
  emitter: Phaser.GameObjects.Particles.ParticleEmitter,
  x: number,
  y: number,
): void {
  if (emitter.active) {
    emitter.emitParticleAt(x, y, 2);
  }
}

/** Один пуск — одна запись. Две ракеты подряд звучат вместе. */
export function playRocketShot(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(rocketShot.key)) {
    return;
  }
  scene.sound.play(rocketShot.key, { volume: rocketShot.volume });
}

/** Один выстрел снарядом — одна запись. Два выстрела звучат вместе. */
export function playTankShot(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(tankShot.key)) {
    return;
  }
  scene.sound.play(tankShot.key, { volume: tankShot.volume });
}

/** Одна пуля БТР — одна запись. Следующая пуля начинает свою. */
export function playBtrShot(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(btrShot.key)) {
    return;
  }
  scene.sound.play(btrShot.key, { volume: btrShot.volume });
}

/** Один разрыв — одна запись. Два попадания рядом звучат вместе. */
export function playRocketHit(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(rocketHit.key)) {
    return;
  }
  scene.sound.play(rocketHit.key, { volume: rocketHit.volume });
}
