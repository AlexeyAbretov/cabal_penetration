/**
 * Гусеничный танк. Кадры хода смотрят вправо, клетка 128×128.
 * Снаряд — уменьшенный кадр тяжёлого снаряда, нос влево.
 * Взрыв снаряда — лента tank-shell-explosion, 16 кадров 102×85.
 * Остов — та же клетка, нос вправо. В игре всё своими пикселями.
 */
export const tankWalk = [
  {
    key: 'tank-walk-0',
    url: 'assets/enemies/tank/walk/frame_000.png',
  },
  {
    key: 'tank-walk-1',
    url: 'assets/enemies/tank/walk/frame_001.png',
  },
  {
    key: 'tank-walk-2',
    url: 'assets/enemies/tank/walk/frame_002.png',
  },
  {
    key: 'tank-walk-3',
    url: 'assets/enemies/tank/walk/frame_003.png',
  },
  {
    key: 'tank-walk-4',
    url: 'assets/enemies/tank/walk/frame_004.png',
  },
] as const;

/** Выстрел. Башня уже повёрнута, клетка та же 128×128, смотрит вправо. */
export const tankFire = {
  key: 'tank-fire',
  url: 'assets/enemies/tank/shooting/tank-shooting.png',
} as const;

export const tankShellImage = {
  key: 'tank-shell',
  url: 'assets/enemies/tank/shooting/tank-shell.png',
  width: 48,
  height: 24,
} as const;

/** Остов после гибели. Клетка 128×128, нос вправо, как кадры хода. */
export const tankWreck = {
  key: 'tank-wreck',
  url: 'assets/enemies/tank/tank-wreck.png',
} as const;

export const tankBurst = {
  key: 'tank-shell-burst',
  url: 'assets/enemies/tank/shooting/tank-shell-explosion.png',
  frameWidth: 102,
  frameHeight: 85,
  frames: 16,
  anim: 'tank-shell-burst',
  /** В исходном ролике кадр держится 71 мс. */
  frameRate: 14,
} as const;
