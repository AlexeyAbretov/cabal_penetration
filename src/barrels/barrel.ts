import Phaser from 'phaser';
import { circleHitsRect, type HitBox } from '../combat';
import { grenade } from '../constants';
import { shotFace, type Cover, type ShotFace } from '../cover';
import type { Rect } from '../layout';
import type { Debris } from '../gfx/debris';
import type { SheetBurn } from '../gfx/sheetBurn';

/** Точка отверстия на листе топливной бочки или еврокуба. */
export type BarrelHit = { u: number; v: number };

/**
 * Строка одной бочки. Топливо и еврокуб помнят отверстия и счёт попаданий.
 * У деревянной оба поля пустые.
 */
export type BarrelRow = {
  hp: number;
  whole: boolean;
  hits?: BarrelHit[];
  shots?: number;
};

/**
 * Одна бочка на поле. Деревянная, топливная и еврокуб держат один контракт:
 * строка, место, вспышка, лицо пули, укрытие и разрыв.
 */
export type Barrel = {
  note(): BarrelRow;
  recall(row: Record<string, unknown>): void;
  place(field: Rect): void;
  step(delta: number): void;
  face(damage: number): ShotFace | null;
  shield(): Cover | null;
  blast(x: number, y: number): void;
};

/** Холст, по которому бьют пуля, граната и проверка укрытия. */
export type BarrelPose = {
  x: number;
  y: number;
  w: number;
  h: number;
  mask: Uint8Array | null;
  whole: boolean;
  image: Phaser.GameObjects.Image;
};

/** Щепа дерева, искры и пламя листа, куски еврокуба. Одно на всё поле. */
export type BarrelFx = {
  field: () => Rect | null;
  onBreak: (score: number, rx: number, ry: number) => void;
  spawn: (
    x: number,
    y: number,
    power: number,
    planks: number,
    count: number,
  ) => void;
  debris: Debris;
  fire: SheetBurn;
  boom: (x: number, y: number) => void;
  /**
   * Верх листа режется на куски. Каждый летит от середины в свою сторону.
   * Нижняя доля остаётся на листе.
   */
  shatter: (
    key: string,
    left: number,
    top: number,
    w: number,
    h: number,
    remains: number,
  ) => void;
};

/** Доля поля в момент слома. Нет кадра — доля марки. */
export function breakAt(
  x: number,
  y: number,
  rx: number,
  ry: number,
  field: Rect | null,
): { rx: number; ry: number } {
  if (!field) {
    return { rx, ry };
  }
  return {
    rx: (x - field.x) / Math.max(1, field.width),
    ry: (y - field.y) / Math.max(1, field.height),
  };
}

export function readNum(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

export function readRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

/** Жизнь из строки бочки. Строка без числа жизнь не трогает. */
export function takeLife(
  row: Record<string, unknown>,
  hp: number,
  maxHp: number,
  whole: boolean,
): { hp: number; whole: boolean } {
  const next = readNum(row.hp);
  let life = hp;
  let standing = whole;
  if (next !== null) {
    life = Math.min(maxHp, Math.max(0, next));
  }
  if (row.whole === false) {
    standing = false;
    life = 0;
  }
  return { hp: life, whole: standing };
}

/** Вспышка попадания. На нуле краска снова своя. */
export function tickFlash(
  image: Phaser.GameObjects.Image,
  flash: number,
  delta: number,
  tint: number,
): number {
  const left = Math.max(0, flash - delta);
  if (left > 0) {
    image.setTint(tint);
  } else {
    image.clearTint();
  }
  return left;
}

export function barrelBox(keg: BarrelPose): HitBox {
  const x = Math.round(keg.x);
  const y = Math.round(keg.y);
  return {
    left: x - keg.w / 2,
    right: x + keg.w / 2,
    top: y - keg.h / 2,
    bottom: y + keg.h / 2,
  };
}

export function barrelOpaque(keg: BarrelPose, x: number, y: number): boolean {
  const mask = keg.mask;
  if (!mask || keg.w < 1) {
    return false;
  }
  const face = barrelBox(keg);
  const lx = Math.floor(x - face.left);
  const ly = Math.floor(y - face.top);
  if (lx < 0 || ly < 0 || lx >= keg.w || ly >= keg.h) {
    return false;
  }
  return mask[ly * keg.w + lx] === 1;
}

export function barrelInCircle(
  keg: BarrelPose,
  x: number,
  y: number,
  radius: number,
): boolean {
  const face = barrelBox(keg);
  if (!circleHitsRect(x, y, radius, face)) {
    return false;
  }
  const mask = keg.mask;
  if (!mask) {
    return true;
  }
  const r2 = radius * radius;
  for (let ly = 0; ly < keg.h; ly += 1) {
    for (let lx = 0; lx < keg.w; lx += 1) {
      if (mask[ly * keg.w + lx] !== 1) {
        continue;
      }
      const dx = face.left + lx + 0.5 - x;
      const dy = face.top + ly + 0.5 - y;
      if (dx * dx + dy * dy <= r2) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Дерево бочки. Пустой угол холста пулю не берёт и дальний объект не
 * закрывает.
 */
export function barrelFace(
  keg: BarrelPose,
  amount: number,
  wound: (amount: number, x: number, y: number) => void,
): ShotFace | null {
  if (!keg.whole || keg.w < 1) {
    return null;
  }
  const face = barrelBox(keg);
  const solid = keg.mask
    ? (x: number, y: number) => barrelOpaque(keg, x, y)
    : () => true;
  return shotFace(keg.image, face, solid, (x, y) => {
    wound(amount, x, y);
  });
}

/**
 * Плотный пиксель бочки закрывает пехоту за собой. Сбитый верх и углы
 * холста — нет.
 */
export function barrelShield(keg: BarrelPose): Cover | null {
  if (!keg.mask || keg.w < 1) {
    return null;
  }
  const box = barrelBox(keg);
  return {
    box,
    sole: box.bottom,
    opaque: (x, y) => barrelOpaque(keg, x, y),
  };
}

/** Разрыв снимает бочку, чьё дерево входит в круг. */
export function barrelBlast(
  keg: BarrelPose,
  hp: number,
  x: number,
  y: number,
  wound: (amount: number, x: number, y: number) => void,
): void {
  if (!keg.whole || !barrelInCircle(keg, x, y, grenade.blastRadius)) {
    return;
  }
  wound(hp, x, y);
}
