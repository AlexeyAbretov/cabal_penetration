import type { BarrelMark } from '../barrels';
import type { SheetMetalMark } from '../gfx/sheetMetal';
import type { FieldFacadeMark } from '../gfx/fieldFacades';
import type {
  JetMark,
  PicketMark,
  PropMark,
  RailMark,
  RockMark,
  RuinMark,
  SandbagMark,
  ShortMark,
  TownSignMark,
  TreeMark,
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
