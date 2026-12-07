import Phaser from 'phaser';
import { enemyExplosion } from '../constants';
import { effectLoudness } from '../soundVolume';
import { palette } from '../palette';

type BlastAt = { x: number; y: number };

const secondPuffMs = 90;
const dotKey = 'jet-blast-dot';

/**
 * Два клуба, второй чуть позже. Сначала нос, потом фюзеляж.
 * Остов уже под вспышкой: она гаснет, корпус остаётся.
 * depth — слой осколков. У самолёта это над полем.
 */
export function jetDeathBlast(
  scene: Phaser.Scene,
  nose: BlastAt,
  body: BlastAt,
  scale: number,
  depth = 1.4,
): void {
  playEnemyExplosion(scene);
  puff(scene, nose.x, nose.y, scale, depth);
  scene.time.delayedCall(secondPuffMs, () => {
    if (!scene.sys.isActive()) {
      return;
    }
    puff(scene, body.x, body.y, scale, depth);
  });
}

/** Один разрыв — одна запись. Два разрыва рядом звучат вместе. */
function playEnemyExplosion(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(enemyExplosion.key)) {
    return;
  }
  scene.sound.play(enemyExplosion.key, {
    volume: effectLoudness(enemyExplosion.key, enemyExplosion.volume),
  });
}

function puff(
  scene: Phaser.Scene,
  x: number,
  y: number,
  scale: number,
  depth: number,
): void {
  const key = ensureDot(scene);
  if (scene.textures.exists(key)) {
    const sparks = scene.add.particles(x, y, key, {
      lifespan: { min: 220, max: 520 },
      speed: { min: 30 * scale, max: 220 * scale },
      scale: { start: 1.4 * scale, end: 0 },
      alpha: { start: 1, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
      color: [palette.sparkLite, 0xff8a22, 0xff2a10],
      gravityY: 280 * scale,
      emitting: false,
    });
    sparks.setDepth(depth + 0.06);
    sparks.explode(18);
    scene.time.delayedCall(700, () => sparks.destroy());
  }

  const fire = scene.add
    .circle(x, y, 16 * scale, 0xff4a12, 0.95)
    .setDepth(depth + 0.02);
  const core = scene.add
    .circle(x, y, 7 * scale, palette.sparkLite, 1)
    .setDepth(depth + 0.08);
  scene.tweens.add({
    targets: [fire, core],
    alpha: 0,
    scale: 2.8,
    duration: 320,
    onComplete: () => {
      fire.destroy();
      core.destroy();
    },
  });

  for (let i = 0; i < 5; i += 1) {
    const bit = scene.add
      .rectangle(
        x,
        y,
        8 * scale,
        3 * scale,
        i % 2 === 0 ? palette.grassDeep : palette.line,
      )
      .setDepth(depth);
    const angle = Phaser.Math.FloatBetween(-Math.PI * 0.9, -Math.PI * 0.1);
    const dist = Phaser.Math.Between(28, 72) * scale;
    scene.tweens.add({
      targets: bit,
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist + 18 * scale,
      angle: Phaser.Math.Between(-160, 160),
      alpha: 0,
      duration: 460,
      onComplete: () => bit.destroy(),
    });
  }
}

function ensureDot(scene: Phaser.Scene): string {
  if (scene.textures.exists(dotKey)) {
    return dotKey;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return dotKey;
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(4, 4, 3.5, 0, Math.PI * 2);
  ctx.fill();
  scene.textures
    .addCanvas(dotKey, canvas)
    ?.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return dotKey;
}
