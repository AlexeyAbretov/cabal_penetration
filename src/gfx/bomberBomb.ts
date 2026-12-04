/**
 * Летящая бомба бомбардировщика. Кадр 16×48, нос вниз.
 * На экране вдвое мельче кадра; дальше по полю мельчает с глубиной.
 */
export const bomberBomb = {
  key: 'bomber-bomb',
  url: 'assets/enemies/bomber/bomb.png',
  frameWidth: 16,
  frameHeight: 48,
  /** Высота у дорожки в игровых пикселях. */
  display: 24,
} as const;

export const bomberBombTex = bomberBomb.key;
