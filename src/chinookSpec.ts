import { chinookSheet, chinookWreck } from './chinookSheet';

/**
 * Клетка и полёт чинука. Жизни, пауза залпа и очки — на уровне.
 * Пушки — пиксели листа, нос слева. Средняя бьёт снарядом танка,
 * крайние пускают ракеты вертолёта.
 */
export const chinookSpec = {
  frameW: chinookSheet.frameWidth,
  frameH: chinookSheet.frameHeight,
  frames: chinookSheet.frames,
  scale: 1,
  animMs: 80,
  /** Доля ширины поля в секунду. */
  speed: 0.22,
  /** Доля высоты неба: 0 верх, 1 горизонт. */
  lane: 0.4,
  /** Две точки зависания, доля ширины поля. */
  posts: [0.3, 0.7] as const,
  /** Пауза между крайними пушками. */
  sideGapMs: 420,
  flashMs: 160,
  shellScale: 0.5,
  depth: 2.4,
  barDepth: 4.7,
  guns: {
    left: { x: 97, y: 50, spread: -0.2 },
    middle: { x: 119, y: 51 },
    right: { x: 164, y: 51, spread: 0.2 },
  },
  /** Пауза между разрывами, пока корпус ещё цел. */
  breakGap: 150,
  /** Сколько клубов до падения. Точка каждый раз новая. */
  breakCount: 6,
  /** Масштаб клуба, как у сбитого вертолёта. */
  deathScale: 0.85,
  /** Пиксели в секунду за секунду. */
  fallGravity: 1400,
  /** Очаги на листе обломков. Дым и пламя идут вверх от этих точек. */
  wreckFlames: [
    { x: 48, y: 118 },
    { x: 96, y: 114 },
    { x: 140, y: 120 },
    { x: 184, y: 116 },
    { x: 220, y: 122 },
  ] as const,
  wreck: chinookWreck,
} as const;
