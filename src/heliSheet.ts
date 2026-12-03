/**
 * Ударный вертолёт. Клетка хода и выстрела — 192×96.
 * Лист хода — 3×2, последняя клетка пустая: пять кадров винта.
 * На выстреле корпус лицом к камере, две трубки по бокам.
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
} as const;
