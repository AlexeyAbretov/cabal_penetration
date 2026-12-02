import type { Rect } from '../layout';
import type { PictureFieldMarks } from '../campaign/breakables';
import { picketTotal } from '../types';

/**
 * Поля, из которых собирается квота ENEMY и список бонусов.
 * Руины и знаки на поле есть, в квоту не входят.
 */
export const PICTURE_BREAKABLE_KEYS = [
  'fieldFacades',
  'props',
  'shorts',
  'sandbags',
  'rails',
  'barrels',
  'rocks',
  'trees',
  'jets',
  'sheetMetal',
  'pickets',
] as const;

export type PictureBreakableKey = (typeof PICTURE_BREAKABLE_KEYS)[number];

/**
 * Сколько ломаемых объектов на поле. Штакетник зависит от ширины окна.
 */
export function pictureBreakableTotal(
  marks: PictureFieldMarks,
  field: Rect,
): number {
  let total = 0;
  for (const key of PICTURE_BREAKABLE_KEYS) {
    if (key === 'pickets') {
      total += picketTotal(marks.pickets, field);
    } else {
      total += marks[key].length;
    }
  }
  return total;
}

/** Пары «ключ → число марок» для отладки и сверки с keep. */
export function pictureBreakableCounts(
  marks: PictureFieldMarks,
  field: Rect,
): Readonly<Record<PictureBreakableKey, number>> {
  const out = {} as Record<PictureBreakableKey, number>;
  for (const key of PICTURE_BREAKABLE_KEYS) {
    if (key === 'pickets') {
      out[key] = picketTotal(marks.pickets, field);
    } else {
      out[key] = marks[key].length;
    }
  }
  return out;
}
