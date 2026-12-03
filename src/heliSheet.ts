/**
 * Ударный вертолёт. Клетка хода и выстрела — 192×96.
 * Лист хода — 3×2, последняя клетка пустая: пять кадров винта.
 * На выстреле — анфас, пять кадров винта в ряд, корпус и трубки
 * на месте.
 */
export const heliWalk = {
  key: 'heli-walk',
  url: 'assets/enemies/helicopter/walk/heli-walk.png',
  frameWidth: 192,
  frameHeight: 96,
  frames: 5,
} as const;

export const heliFire = {
  key: 'heli-fire',
  url: 'assets/enemies/helicopter/shooting/heli-shooting.png',
  frameWidth: 192,
  frameHeight: 96,
  frames: 5,
} as const;
