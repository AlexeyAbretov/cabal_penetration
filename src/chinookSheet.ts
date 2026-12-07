/**
 * Босс-чинук. Пять кадров винта, каждый своим файлом.
 * Клетка 238×79. Нос слева, корпус на всех кадрах на одном месте.
 */
export const chinookWalk = [
  {
    key: 'chinook-walk-0',
    url: 'assets/enemies/chinook/walk/chinook-walk_0001.png',
  },
  {
    key: 'chinook-walk-1',
    url: 'assets/enemies/chinook/walk/chinook-walk_0002.png',
  },
  {
    key: 'chinook-walk-2',
    url: 'assets/enemies/chinook/walk/chinook-walk_0003.png',
  },
  {
    key: 'chinook-walk-3',
    url: 'assets/enemies/chinook/walk/chinook-walk_0004.png',
  },
  {
    key: 'chinook-walk-4',
    url: 'assets/enemies/chinook/walk/chinook-walk_0005.png',
  },
] as const;

export const chinookSheet = {
  frameWidth: 238,
  frameHeight: 79,
  frames: chinookWalk.length,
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
