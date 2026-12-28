/** Какой лист секции. Новая картинка выбирает свои. */
export type FenceKind =
  'stone' | 'rust' | 'brick' | 'square' | 'wooden' | 'concrete' | 'berm';

/**
 * Одна секция передней стены.
 * x — доля ширины дорожки, середина секции.
 * edge собирает ряд от края дорожки в порядке слева направо.
 * width — ширина в макете Г+, key сохраняет прочность при перестановке.
 * В обычном кадре ширину задаёт лист секции.
 */
export type FenceMark =
  | { kind: FenceKind; x: number }
  | { kind: FenceKind; edge: 'left' | 'right'; width: number; key: string };
