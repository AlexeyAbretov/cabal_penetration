/**
 * Куст и ящики на поле. Несколько стадий, потом дроп.
 * Куст — пиксели, глубина его уменьшает.
 * Ящики — лист своими пикселями, глубина не уменьшает. Руина остаётся.
 * Хитбокс со стадией не сжимается.
 * Очки за объект выше зелёного.
 */
export const scenery = {
  bush: { hp: 4, stages: 3, width: 64, height: 52, score: 500 },
  crate: { hp: 6, stages: 3, width: 42, height: 24, score: 1000 },
  supply: { hp: 6, stages: 3, width: 64, height: 48, score: 1000 },
} as const;

export type PropKind = keyof typeof scenery;

/** Ящики. Ключ crate в игре — лист military. */
export type CratePropKind = Extract<PropKind, 'crate' | 'supply'>;
