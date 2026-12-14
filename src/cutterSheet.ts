/**
 * Босс-катер. Один кадр борта, нос слева.
 * Клетка 256×160. Низ чернил — киль на воде.
 */
export const cutterHull = {
  key: 'cutter',
  url: 'assets/enemies/cutter/cutter.png',
  frameWidth: 256,
  frameHeight: 160,
  inkBottom: 126,
} as const;

/**
 * Обломки того же борта и той же клетки.
 * Нос слева. После разрывов корпус садится этим кадром.
 */
export const cutterWreck = {
  key: 'cutter-wreck',
  url: 'assets/enemies/cutter/cutter-wreck.png',
  frameWidth: 256,
  frameHeight: 160,
} as const;
