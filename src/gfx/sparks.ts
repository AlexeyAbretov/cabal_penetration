import Phaser from 'phaser';
import { palette } from '../palette';

type SparkKind = 'land' | 'pop' | 'chip' | 'puff' | 'blood';

type Spark = {
  x: number;
  y: number;
  life: number;
  max: number;
  kind: SparkKind;
};

type BloodDrop = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: number;
};

/** Короткие вспышки попадания, скола и разрыва. Рисуются в общий слой боя. */
export class Sparks {
  private sparks: Spark[] = [];
  private blood: BloodDrop[] = [];

  add(x: number, y: number, life: number, kind: SparkKind): void {
    this.sparks.push({ x, y, life, max: life, kind });
  }

  /** Капли крови от точки удара. */
  bloodSpray(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const ang = -Math.PI * (0.15 + Math.random() * 0.7);
      const speed = 55 + Math.random() * 130;
      const life = 350 + Math.random() * 280;
      const size = Math.random() < 0.45 ? 2 : 1;
      const color = Math.random() < 0.45 ? palette.bloodDeep : palette.blood;
      this.blood.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        life,
        max: life,
        size,
        color,
      });
    }
  }

  step(delta: number): void {
    const dt = delta / 1000;
    this.sparks = this.sparks.filter((spark) => {
      spark.life -= delta;
      return spark.life > 0;
    });
    const next: BloodDrop[] = [];
    for (const drop of this.blood) {
      drop.life -= delta;
      if (drop.life <= 0) {
        continue;
      }
      drop.vy += 720 * dt;
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      next.push(drop);
    }
    this.blood = next;
  }

  draw(gfx: Phaser.GameObjects.Graphics): void {
    for (const spark of this.sparks) {
      const k = 1 - spark.life / spark.max;
      const alpha = Math.max(0, spark.life / spark.max);
      const reach =
        spark.kind === 'land'
          ? 8 + Math.round(k * 26)
          : spark.kind === 'pop'
            ? 6 + Math.round(k * 14)
            : spark.kind === 'blood'
              ? 10 + Math.round(k * 22)
              : 5;
      const color =
        spark.kind === 'chip'
          ? palette.wallHurt
          : spark.kind === 'puff'
            ? palette.enemyBullet
            : spark.kind === 'blood'
              ? palette.blood
              : palette.explosion;
      const thick = spark.kind === 'blood' ? 3 : 2;
      gfx.fillStyle(color, alpha);
      gfx.fillRect(spark.x - reach / 2, spark.y - thick, reach, thick * 2);
      gfx.fillRect(spark.x - thick, spark.y - reach / 2, thick * 2, reach);
    }
    for (const drop of this.blood) {
      const alpha = Math.max(0, drop.life / drop.max);
      gfx.fillStyle(drop.color, alpha);
      const s = drop.size;
      gfx.fillRect(
        Math.round(drop.x - s / 2),
        Math.round(drop.y - s / 2),
        s,
        s,
      );
    }
  }
}
