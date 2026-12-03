/**
 * БТР. Клетка 128×128. В PNG нос влево — armorVehicle зеркалит вправо.
 * На кадре выстрела красная метка в дуле — игрой не рисуется.
 */
export const btrWalk = [
  {
    key: 'btr-walk-0',
    url: 'assets/enemies/btr/walk/frame_000.png',
  },
  {
    key: 'btr-walk-1',
    url: 'assets/enemies/btr/walk/frame_001.png',
  },
  {
    key: 'btr-walk-2',
    url: 'assets/enemies/btr/walk/frame_002.png',
  },
  {
    key: 'btr-walk-3',
    url: 'assets/enemies/btr/walk/frame_003.png',
  },
  {
    key: 'btr-walk-4',
    url: 'assets/enemies/btr/walk/frame_004.png',
  },
] as const;

/** Выстрел. Башня на игрока, клетка 128×128, нос корпуса вправо. */
export const btrFire = {
  key: 'btr-fire',
  url: 'assets/enemies/btr/shooting/btr-shooting.png',
} as const;

/** Остов после гибели. */
export const btrWreck = {
  key: 'btr-wreck',
  url: 'assets/enemies/btr/btr-wreck.png',
} as const;
