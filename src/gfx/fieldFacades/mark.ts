import type { KilnMark } from '../../types/index';
import type { RectFacadeMark } from '../rectFacades';

/** Прямоугольный фасад или купольная печь — один список картинки. */
export type FieldFacadeMark = RectFacadeMark | ({ facade: 'kiln' } & KilnMark);

export function fieldFacadeRects(
  marks: readonly FieldFacadeMark[],
): RectFacadeMark[] {
  return marks.filter((m): m is RectFacadeMark => m.facade !== 'kiln');
}

export function fieldFacadeKilns(
  marks: readonly FieldFacadeMark[],
): KilnMark[] {
  return marks
    .filter((m): m is { facade: 'kiln' } & KilnMark => m.facade === 'kiln')
    .map(({ facade: _, ...kiln }) => kiln);
}

export function kilnFacades(marks: readonly KilnMark[]): FieldFacadeMark[] {
  return marks.map((mark) => ({ facade: 'kiln' as const, ...mark }));
}
