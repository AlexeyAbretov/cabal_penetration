/**
 * Ящики на поле: пропы в scenery и параметры листа/ролика.
 * Куст остаётся в общем scenery.
 */

/** Пропы-ящики (ключ crate — лист military). */
export const cratePropScenery = {
  crate: { hp: 6, stages: 3, width: 42, height: 24, score: 1000 },
  supply: { hp: 6, stages: 3, width: 64, height: 48, score: 1000 },
} as const;

export type CratePropKind = keyof typeof cratePropScenery;

/**
 * Военный ящик: целый кадр и ролик разрушения в crates/military.
 * lip — срез от верха кадра. Выше него пиксели стираются.
 */
export const crateMilitary = {
  frames: 9,
  frameRate: 12,
  lip: 0.46,
} as const;

/**
 * Жёлтая стопка: целый кадр и ролик разрушения в crates/supply.
 * lip — срез от верха кадра. Выше него пиксели стираются.
 */
export const crateSupply = {
  frames: 9,
  frameRate: 12,
  lip: 0.76,
} as const;
