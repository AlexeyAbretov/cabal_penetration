import { helicopter } from './constants';
import { heliFire, heliWalk } from './heliSheet';

/** Живых вертолётов на сцене, как armorCap у гусеничной брони. */
export const heliCap = 1 as const;

export const heliSpec = {
  hp: helicopter.hp,
  score: helicopter.score,
  /**
   * Темп гусеничной брони, записанный отдельно,
   * чтобы правка танка не двигала вертолёт.
   * speed — доля ширины поля в секунду.
   */
  speed: 0.108,
  shotSpan: 0.2,
  holdMs: 1000,
  frameW: 192,
  frameH: 96,
  /** Меньше брони на поле: профиль с длинным винтом. */
  walkScale: 0.5,
  /**
   * Анфас ниже по ink — чуть крупнее, чтобы корпус совпал с профилем.
   * 91/76 — высота ink хода и выстрела.
   */
  fireScale: 0.5 * (91 / 76),
  walkSole: 94,
  fireSole: 89,
  walkFrames: heliWalk.frames,
  fireFrames: heliFire.frames,
  animMs: 75,
  flashMs: 160,
  /** Ходовой лист нарисован носом влево — в игре едет вправо. */
  facesLeft: true,
  /** Красные точки на кадре heli-shooting. Игра их вырезает. */
  tubes: [
    { x: 65, y: 74, spread: -0.26 },
    { x: 126, y: 73, spread: 0.26 },
  ] as const,
  podMarker: { r: 237, g: 28, b: 36, slack: 28 },
  deathNose: { x: 96, y: 36 },
  deathBody: { x: 96, y: 62 },
  shot: {
    burst: 2,
    gapMs: 420,
    speed: 340,
  },
  walk: heliWalk,
  fire: heliFire,
} as const;
