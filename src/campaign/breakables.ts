import type { Rect } from '../layout';
import type { BarrelMark } from '../barrels';
import type { SheetMetalMark } from '../gfx/sheetMetal';
import type { FieldFacadeMark } from '../gfx/fieldFacades';
import {
  picketTotal,
  type JetMark,
  type PicketMark,
  type PropMark,
  type StakeMark,
  type RailMark,
  type RockMark,
  type RuinMark,
  type SandbagMark,
  type ShortMark,
  type TownSignMark,
  type TreeMark,
} from '../types';

/** Марки поля в одном списке картинки. Забор у ног — отдельно. */
export type PictureFieldMarkMap = {
  fieldFacades: FieldFacadeMark;
  props: PropMark;
  shorts: ShortMark;
  sandbags: SandbagMark;
  rails: RailMark;
  barrels: BarrelMark;
  rocks: RockMark;
  townSigns: TownSignMark;
  ruins: RuinMark;
  trees: TreeMark;
  jets: JetMark;
  sheetMetal: SheetMetalMark;
  pickets: PicketMark;
  /** Забор из веток. В список бонусов не входит. */
  stakes: StakeMark;
};

export type PictureFieldMarkKey = keyof PictureFieldMarkMap;

export type PictureBreakableEntry<
  K extends PictureFieldMarkKey = PictureFieldMarkKey,
> = {
  key: K;
  mark: PictureFieldMarkMap[K];
};

export type PictureBreakable = PictureBreakableEntry;

export type PictureFieldMarks = {
  readonly [K in PictureFieldMarkKey]: readonly PictureFieldMarkMap[K][];
};

export function fieldMark<K extends PictureFieldMarkKey>(
  key: K,
  mark: PictureFieldMarkMap[K],
): PictureBreakableEntry<K> {
  return { key, mark };
}

/** Несколько марок одного типа в список картинки. */
export function fieldMarks<K extends PictureFieldMarkKey>(
  key: K,
  marks: readonly PictureFieldMarkMap[K][],
): PictureBreakableEntry<K>[] {
  return marks.map((mark) => fieldMark(key, mark));
}

const emptyBuckets = (): PictureFieldMarks => ({
  fieldFacades: [],
  props: [],
  shorts: [],
  sandbags: [],
  rails: [],
  barrels: [],
  rocks: [],
  townSigns: [],
  ruins: [],
  trees: [],
  jets: [],
  sheetMetal: [],
  pickets: [],
  stakes: [],
});

/** Раскладывает единый список по типам для сцены и земли. */
export function splitBreakables(
  entries: readonly PictureBreakable[],
): PictureFieldMarks {
  const out = emptyBuckets();
  for (const entry of entries) {
    const row = out[
      entry.key
    ] as unknown as PictureFieldMarkMap[typeof entry.key][];
    row.push(entry.mark);
  }
  return out;
}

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
