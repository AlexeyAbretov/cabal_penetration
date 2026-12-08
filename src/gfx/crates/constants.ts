/**
 * Ящики на поле: кадр листа и ролик разрушения.
 * Жизни, размер и очки — в scenery.
 */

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
