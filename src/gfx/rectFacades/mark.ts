import type {
  ArchMark,
  HouseMark,
  StatueMark,
  StairMark,
} from '../../types/index';

export type RectFacadeKind = 'house' | 'stair' | 'arch' | 'statue';

export type RectFacadeMark =
  | ({ facade: 'house' } & HouseMark)
  | ({ facade: 'stair' } & StairMark)
  | ({ facade: 'arch' } & ArchMark)
  | ({ facade: 'statue' } & StatueMark);

export function rectFacadeHouses(
  marks: readonly RectFacadeMark[],
): HouseMark[] {
  return marks
    .filter((m): m is { facade: 'house' } & HouseMark => m.facade === 'house')
    .map(({ facade: _, ...house }) => house);
}

export function rectFacadeStairs(
  marks: readonly RectFacadeMark[],
): StairMark[] {
  return marks
    .filter((m): m is { facade: 'stair' } & StairMark => m.facade === 'stair')
    .map(({ facade: _, ...stair }) => stair);
}

export function rectFacadeArches(marks: readonly RectFacadeMark[]): ArchMark[] {
  return marks
    .filter((m): m is { facade: 'arch' } & ArchMark => m.facade === 'arch')
    .map(({ facade: _, ...arch }) => arch);
}

export function rectFacadeStatues(
  marks: readonly RectFacadeMark[],
): StatueMark[] {
  return marks
    .filter(
      (m): m is { facade: 'statue' } & StatueMark => m.facade === 'statue',
    )
    .map(({ facade: _, ...statue }) => statue);
}

export function houseFacades(marks: readonly HouseMark[]): RectFacadeMark[] {
  return marks.map((mark) => ({ facade: 'house', ...mark }));
}

export function stairFacades(marks: readonly StairMark[]): RectFacadeMark[] {
  return marks.map((mark) => ({ facade: 'stair', ...mark }));
}

export function archFacades(marks: readonly ArchMark[]): RectFacadeMark[] {
  return marks.map((mark) => ({ facade: 'arch', ...mark }));
}

export function statueFacades(marks: readonly StatueMark[]): RectFacadeMark[] {
  return marks.map((mark) => ({ facade: 'statue', ...mark }));
}
