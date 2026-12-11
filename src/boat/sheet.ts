/**
 * Катер с пулемётом. Клетка 184×80, нос вправо.
 * Киль — строка sole, она садится на воду.
 * Дуло — срез ствола на носу, казённик левее.
 */

export const boatHull = {
  key: 'boat-hull',
  url: 'assets/enemies/boat/boat.png',
  w: 184,
  h: 80,
} as const;

/** Обломок после гибели. Та же клетка, что у живого катера. */
export const boatWreck = {
  key: 'boat-wreck',
  url: 'assets/enemies/boat/boat-wreck.png',
  w: 184,
  h: 80,
} as const;

/** Строка киля. Низ прозрачный, корпус выше подошвы кадра. */
export const boatSole = 77;

export const boatMuzzle = { x: 151, y: 36 } as const;

export const boatBreech = { x: 122, y: 36 } as const;

export const boatDeathNose = { x: 168, y: 48 } as const;

export const boatDeathBody = { x: 72, y: 52 } as const;
