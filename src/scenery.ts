import { cratePropScenery } from './gfx/crates';

/**
 * Куст и ящики на поле. Несколько стадий, потом дроп.
 * Куст — пиксели, глубина его уменьшает.
 * Ящики — лист своими пикселями, глубина не уменьшает. Руина остаётся.
 * Хитбокс со стадией не сжимается.
 * Параметры ящиков — в gfx/crates.
 * Очки за объект выше зелёного.
 */
export const scenery = {
  bush: { hp: 4, stages: 3, width: 64, height: 52, score: 500 },
  ...cratePropScenery,
} as const;

export type PropKind = keyof typeof scenery;
