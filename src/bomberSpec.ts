import { bomber } from './constants';
import { bomberSheet } from './bomberSheet';

/** Один живой бомбардировщик на сцене. */
export const bomberCap = 1 as const;

export const bomberSpec = {
  hp: bomber.hp,
  score: bomber.score,
  frameW: bomberSheet.frameWidth,
  frameH: bomberSheet.frameHeight,
  scale: 1,
  /**
   * Доля высоты неба в секунду. Заход короткий: конец держит X,
   * который был у солдата на старте.
   */
  approach: 1.65,
  /** Доля ширины поля в секунду. Уход за край после сброса. */
  exit: 0.9,
  flightMs: 780,
  blastRadius: 64,
  aimRadius: 22,
  hitRadius: 14,
  armT: 0.08,
  lateT: 0.92,
  /**
   * Красные точки на листе, под крыльями. Игра их вырезает.
   * Бомба падает отвесно из этой точки, не в солдата.
   */
  bays: [
    { x: 51, y: 88, spread: -0.26 },
    { x: 107, y: 88, spread: 0.26 },
  ] as const,
  /** Пауза между ракетными отсеками одного захода. */
  rocketGapMs: 420,
  bayMarker: { r: 237, g: 28, b: 36, slack: 28 },
  /** Нос листа. Вспышка гибели. */
  nose: { x: 79, y: 57 },
  body: { x: 80, y: 78 },
  /** Пауза между заходами, если картинка не задала свою. */
  gap: { min: 5200, max: 8400 },
  sheet: bomberSheet,
} as const;
