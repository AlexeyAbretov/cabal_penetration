/**
 * Босс-чинук. Пять кадров винта в ряд, клетка 256×62.
 * Нос на листе слева. Корпус на всех кадрах на одном месте.
 */
export const chinookSheet = {
  key: 'chinook-boss',
  url: 'assets/enemies/chinook/chinook.png',
  frameWidth: 256,
  frameHeight: 62,
  frames: 5,
} as const;

/**
 * Обломки. Клетка 256×256, корпус по вертикали посередине.
 * Нос слева, как у живого листа. Низ чернил — подошва на земле.
 */
export const chinookWreck = {
  key: 'chinook-wreck',
  url: 'assets/enemies/chinook/chinook-wreck.png',
  frameWidth: 256,
  frameHeight: 256,
  inkBottom: 181,
} as const;
