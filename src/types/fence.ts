/** Какой лист секции. Новая картинка выбирает свои. */
export type FenceKind = 'stone' | 'rust' | 'brick' | 'square' | 'wooden';

/** К какому краю дорожки прижать кусок. */
export type FenceEdge = 'start' | 'end';

/**
 * Кусок передней стены. Секции сходятся встык.
 * share — доля ширины дорожки на одну секцию. Нет доли — ширина листа.
 * start прижимает левый край кладки к левому краю дорожки.
 * end прижимает правый край кладки к правому краю дорожки.
 * Дыра — пустое место между кусками, не слот сетки.
 */
export type FenceMark = {
  kind: FenceKind;
  count: number;
  edge: FenceEdge;
  share?: number;
};
