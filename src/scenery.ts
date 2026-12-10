/**
 * Куст, папоротник, пальма, коряга, сломанное дерево, ветка, лодка и ящики.
 * Куст, папоротник, пальма, коряга, дерево, ветка и лодка — пиксели,
 * глубина их уменьшает.
 * Папоротник ломается как куст: перья, стержни, перья на земле.
 * Пальма стоит подошвой: веер вай и кольчатый ствол.
 * Коряга — тонкие стволы и ветки. Дерево — толстый слом для водоёма.
 * Ветка — один вертикальный прут из воды, один слом.
 * Лодка стоит подошвой на песке. Нос влево или вправо,
 * и под углом к горизонту: плюс опускает нос.
 * Очередь колет щепой, граната сносит сразу. Слом оставляет доски.
 * Ящики — лист своими пикселями, глубина не уменьшает. Руина остаётся.
 * Хитбокс со стадией не сжимается.
 * Очки за объект выше зелёного.
 */
export const scenery = {
  bush: { hp: 4, stages: 3, width: 64, height: 52, score: 500 },
  fern: { hp: 4, stages: 3, width: 72, height: 64, score: 500 },
  palm: { hp: 8, stages: 3, width: 136, height: 176, score: 1000 },
  snag: { hp: 4, stages: 3, width: 96, height: 58, score: 500 },
  log: { hp: 6, stages: 1, width: 140, height: 80, score: 1000 },
  stick: { hp: 2, stages: 1, width: 16, height: 48, score: 500 },
  boat: { hp: 8, stages: 3, width: 176, height: 68, score: 1000 },
  crate: { hp: 6, stages: 3, width: 42, height: 24, score: 1000 },
  supply: { hp: 6, stages: 3, width: 64, height: 48, score: 1000 },
} as const;

export type PropKind = keyof typeof scenery;

/** Ящики. Ключ crate в игре — лист military. */
export type CratePropKind = Extract<PropKind, 'crate' | 'supply'>;
