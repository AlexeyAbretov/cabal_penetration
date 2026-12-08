import Phaser from 'phaser';

/** Летящий прямоугольник: щепка дерева, жерди, штакетника, крошка. */
export type FlyingChip = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: number;
  life: number;
  max: number;
  spin: boolean;
};

/** Середина щепки в точке удара. */
export function flyingChip(
  x: number,
  y: number,
  vx: number,
  vy: number,
  w: number,
  h: number,
  color: number,
  life: number,
  spin: boolean,
): FlyingChip {
  return {
    x: x - w / 2,
    y: y - h / 2,
    vx,
    vy,
    w,
    h,
    color,
    life,
    max: life,
    spin,
  };
}

/**
 * Жизнь, альфа после 0.4, поворот раз в 80 мс.
 * Кромка: широкая щепка — полоска сверху, узкая — точка.
 * `null` кромку не рисует.
 */
export function paintFlyingChips<T extends FlyingChip>(
  chips: readonly T[],
  gfxOf: (chip: T) => Phaser.GameObjects.Graphics,
  rimOf: (chip: T, w: number, h: number) => number | null,
): void {
  for (const chip of chips) {
    const k = chip.life / chip.max;
    if (k <= 0) {
      continue;
    }
    const alpha = k > 0.4 ? 1 : k / 0.4;
    const spun = chip.spin && Math.floor((chip.max - chip.life) / 80) % 2 === 1;
    const w = spun ? chip.h : chip.w;
    const h = spun ? chip.w : chip.h;
    const x = Math.round(chip.x);
    const y = Math.round(chip.y);
    const gfx = gfxOf(chip);
    gfx.fillStyle(chip.color, alpha);
    gfx.fillRect(x, y, w, h);
    const rim = rimOf(chip, w, h);
    if (rim === null) {
      continue;
    }
    gfx.fillStyle(rim, alpha);
    if (w >= 5 && h >= 2) {
      gfx.fillRect(x, y, w, 1);
    } else {
      gfx.fillRect(x, y, 1, 1);
    }
  }
}

/** Светлая кромка только у широкой щепки. Узкая остаётся одним цветом. */
export function wideRim(
  color: number,
): (chip: FlyingChip, w: number, h: number) => number | null {
  return (_chip, w, h) => (w >= 5 && h >= 2 ? color : null);
}
