import type { Rect } from '../layout';
import type { BarrelMark } from '../barrels';
import { firmBoat, type BoatMark } from '../boats';
import { firmContainer, type ContainerMark } from '../containers';
import { firmCrane, type CraneMark } from '../cranes';
import { firmDockHangar, type DockHangarMark } from '../dockHangars';
import type { SheetMetalMark } from '../gfx/sheetMetal';
import type { FieldFacadeMark } from '../gfx/fieldFacades';
import {
  firmProp,
  firmRock,
  firmTree,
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
  containers: ContainerMark;
  cranes: CraneMark;
  dockHangars: DockHangarMark;
  boats: BoatMark;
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
  containers: [],
  cranes: [],
  dockHangars: [],
  boats: [],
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
  'containers',
  'cranes',
  'dockHangars',
  'boats',
  'rocks',
  'trees',
  'jets',
  'sheetMetal',
  'pickets',
] as const;

export type PictureBreakableKey = (typeof PICTURE_BREAKABLE_KEYS)[number];

/**
 * Сколько ломаемых объектов на поле. Штакетник зависит от ширины окна.
 * Пальма, куст, папоротник, камень, дерево, контейнер, кран,
 * портовый ангар и лодка с firm сюда не входят.
 */
export function pictureBreakableTotal(
  marks: PictureFieldMarks,
  field: Rect,
): number {
  let total = 0;
  for (const key of PICTURE_BREAKABLE_KEYS) {
    if (key === 'pickets') {
      total += picketTotal(marks.pickets, field);
    } else if (key === 'props') {
      total += propShares(marks.props);
    } else if (key === 'rocks') {
      total += rockShares(marks.rocks);
    } else if (key === 'trees') {
      total += treeShares(marks.trees);
    } else if (key === 'containers') {
      total += containerShares(marks.containers);
    } else if (key === 'cranes') {
      total += craneShares(marks.cranes);
    } else if (key === 'dockHangars') {
      total += dockHangarShares(marks.dockHangars);
    } else if (key === 'boats') {
      total += boatShares(marks.boats);
    } else {
      total += marks[key].length;
    }
  }
  return total;
}

/** Ломаемые пропы. Пальма, куст и папоротник с firm не входят. */
function propShares(marks: readonly PropMark[]): number {
  let total = 0;
  for (const mark of marks) {
    if (firmProp(mark)) {
      continue;
    }
    total += 1;
  }
  return total;
}

/** Ломаемые камни. Камень с firm в число не входит. */
function rockShares(marks: readonly RockMark[]): number {
  let total = 0;
  for (const mark of marks) {
    if (firmRock(mark)) {
      continue;
    }
    total += 1;
  }
  return total;
}

/** Ломаемые контейнеры. Контейнер с firm в число не входит. */
function containerShares(marks: readonly ContainerMark[]): number {
  let total = 0;
  for (const mark of marks) {
    if (firmContainer(mark)) {
      continue;
    }
    total += 1;
  }
  return total;
}

/** Ломаемые краны. Кран с firm в число не входит. */
function craneShares(marks: readonly CraneMark[]): number {
  let total = 0;
  for (const mark of marks) {
    if (firmCrane(mark)) {
      continue;
    }
    total += 1;
  }
  return total;
}

/** Ломаемые лодки. Лодка с firm в число не входит. */
function boatShares(marks: readonly BoatMark[]): number {
  let total = 0;
  for (const mark of marks) {
    if (firmBoat(mark)) {
      continue;
    }
    total += 1;
  }
  return total;
}

/** Ломаемые ангары. Ангар с firm в число не входит. */
function dockHangarShares(marks: readonly DockHangarMark[]): number {
  let total = 0;
  for (const mark of marks) {
    if (firmDockHangar(mark)) {
      continue;
    }
    total += 1;
  }
  return total;
}

/** Ломаемые деревья. Дерево с firm в число не входит. */
function treeShares(marks: readonly TreeMark[]): number {
  let total = 0;
  for (const mark of marks) {
    if (firmTree(mark)) {
      continue;
    }
    total += 1;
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
    } else if (key === 'props') {
      out[key] = propShares(marks.props);
    } else if (key === 'rocks') {
      out[key] = rockShares(marks.rocks);
    } else if (key === 'trees') {
      out[key] = treeShares(marks.trees);
    } else if (key === 'containers') {
      out[key] = containerShares(marks.containers);
    } else if (key === 'cranes') {
      out[key] = craneShares(marks.cranes);
    } else if (key === 'dockHangars') {
      out[key] = dockHangarShares(marks.dockHangars);
    } else if (key === 'boats') {
      out[key] = boatShares(marks.boats);
    } else {
      out[key] = marks[key].length;
    }
  }
  return out;
}
