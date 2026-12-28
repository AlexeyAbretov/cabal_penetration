import { hud, type DropKind } from './constants';
import { type WeaponId } from './guns';
import { difficultyById } from './difficulty';
import { marchFrom, type March } from './campaign/march';
import { route } from './campaign/route';
import { gameRuntime } from './runtime';
import type { BarrelRow } from './barrels';
import type { BoatRow } from './boats';
import type { ContainerRow } from './containers';
import type { CraneRow } from './cranes';
import type { DockHangarRow } from './dockHangars';
import {
  readNum,
  readFlight,
  type GrenadeRow,
  readRecord,
  type DropRow,
  type GoneRow,
  type HpPhase,
  type JetRow,
  type PropRow,
  type RailRow,
  type RockRow,
  type RuinBlock,
  type TreeRow,
} from './fieldSnapshot';
import type { ObjectRow } from './types';

/** Новый слот. Старая запись — generators, потом forklifts. */
function readSheetMetalKeep(data: unknown): ObjectRow[] {
  const row = readRecord(data);
  if (!row) {
    return [];
  }
  if (Array.isArray(row.sheetMetal)) {
    return row.sheetMetal as ObjectRow[];
  }
  const out: ObjectRow[] = [];
  if (Array.isArray(row.generators)) {
    out.push(...(row.generators as ObjectRow[]));
  }
  if (Array.isArray(row.forklifts)) {
    out.push(...(row.forklifts as ObjectRow[]));
  }
  return out;
}

/**
 * Дома, лестницы, арки, статуи и печи. Старая запись — rectFacades + kilns
 * или houses, stairs, arches, statues подряд.
 */
function readFieldFacadesKeep(data: unknown): HpPhase[] {
  const row = readRecord(data);
  if (!row) {
    return [];
  }
  if (Array.isArray(row.fieldFacades)) {
    const merged = row.fieldFacades as HpPhase[];
    if (merged.length > 0) {
      return merged;
    }
  }
  return [...readRectFacadesKeep(data), ...readKilnsKeep(data)];
}

/** Часть миграции: прямоугольные фасады до fieldFacades. */
function readRectFacadesKeep(data: unknown): HpPhase[] {
  const row = readRecord(data);
  if (!row) {
    return [];
  }
  if (Array.isArray(row.rectFacades)) {
    const merged = row.rectFacades as HpPhase[];
    if (merged.length > 0) {
      return merged;
    }
  }
  const out: HpPhase[] = [];
  for (const key of ['houses', 'stairs', 'arches', 'statues'] as const) {
    if (Array.isArray(row[key])) {
      out.push(...(row[key] as HpPhase[]));
    }
  }
  return out;
}

function readKilnsKeep(data: unknown): HpPhase[] {
  const row = readRecord(data);
  if (!row || !Array.isArray(row.kilns)) {
    return [];
  }
  return row.kilns as HpPhase[];
}

/**
 * Бой этой вкладки. Обновление страницы читает запись обратно.
 * Закрытая вкладка её стирает. «Продолжить» её не читает:
 * уровень для заставки лежит в localStorage.
 * Смена картинки пишет заход заново, поле и ствол туда не входят.
 */
export type Keep = {
  v: 1 | 2;
  aim?: { x: number; y: number };
  flights?: GrenadeRow[];
  fresh: boolean;
  march: March;
  paused: boolean;
  help: boolean;
  choosing: 'restart' | null;
  down: 'continue' | 'over' | null;
  cleared: boolean;
  settled: boolean;
  clearWait: number;
  clearHold: number;
  angle: number;
  hurt: number;
  slain: number;
  quota: number;
  weapon: WeaponId;
  holdLeft: number;
  ratio: number;
  kneel: boolean;
  wall: number[] | Record<string, number>;
  fieldFacades: HpPhase[];
  rocks: RockRow[];
  townSigns: ObjectRow[];
  jets: JetRow[];
  sheetMetal: ObjectRow[];
  ruins: RuinBlock[][];
  trees: TreeRow[];
  barrels: BarrelRow[];
  containers: ContainerRow[];
  cranes: CraneRow[];
  dockHangars: DockHangarRow[];
  boats: BoatRow[];
  props: PropRow[];
  shorts: GoneRow[];
  bags: GoneRow[];
  rails: RailRow[];
  pickets: boolean[][] | Record<string, number>;
  stakes: boolean[][];
  drops: DropRow[];
  /**
   * Хвост долей с объектов, включая пустые.
   * Старая запись — плоский остаток, без пустых долей.
   */
  bag: DropKind[][] | DropKind[];
  /** Хвост долей бонусов с врагов. null — запись ещё без этого поля. */
  enemyBag: DropKind[][] | null;
  infantry: unknown;
  diver: unknown;
  armor: unknown;
  boat: unknown;
  helicopter: unknown;
  bomber: unknown;
  chinook: unknown;
  cutter: unknown;
  truck: unknown;
};

/** Смена картинки. Поле ещё не собрано, обновление откроет её с начала. */
export function storeFresh(march: March): void {
  storeKeep(blank(march, true));
}

export function storeKeep(keep: Keep): void {
  const key = gameRuntime().keepKey;
  if (!key) {
    return;
  }
  try {
    sessionStorage.setItem(key, JSON.stringify(keep));
  } catch {
    // Квота или закрытое хранилище. Бой в этой вкладке
    // просто не переживёт обновление.
  }
}

export function readKeep(): Keep | null {
  const key = gameRuntime().keepKey;
  if (!key) {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) {
      return null;
    }
    const data = JSON.parse(raw) as Partial<Keep>;
    const projected = data.v === 2 && gameRuntime().projectedVillage;
    if (data.v !== 1 && !projected) {
      return null;
    }
    const march = sanitizeMarch(data.march);
    if (!march) {
      return null;
    }
    return {
      v: projected ? 2 : 1,
      aim: projected
        ? (readFlight(data.aim, ['x', 'y']) ?? undefined)
        : undefined,
      flights:
        projected && Array.isArray(data.flights) ? data.flights : undefined,
      fresh: data.fresh === true,
      march,
      paused: data.paused === true,
      help: data.help === true,
      choosing: data.choosing === 'restart' ? 'restart' : null,
      down: data.down === 'continue' || data.down === 'over' ? data.down : null,
      cleared: data.cleared === true,
      settled: data.settled === true,
      clearWait: count(data.clearWait, 120_000),
      clearHold: count(data.clearHold, 120_000),
      angle: readNum(data.angle) ?? -5,
      hurt: count(data.hurt, 20_000),
      slain: count(data.slain, 10_000),
      quota: count(data.quota, 10_000),
      weapon:
        data.weapon === 'machinegun' || data.weapon === 'shotgun'
          ? data.weapon
          : 'rifle',
      holdLeft: count(data.holdLeft, 20_000),
      ratio: ratioOf(data.ratio),
      kneel: data.kneel === true,
      wall: projected ? sectionHealth(data.wall) : legacyWall(data.wall, march),
      fieldFacades: readFieldFacadesKeep(data),
      rocks: Array.isArray(data.rocks) ? (data.rocks as RockRow[]) : [],
      townSigns: Array.isArray(data.townSigns)
        ? (data.townSigns as ObjectRow[])
        : [],
      jets: Array.isArray(data.jets) ? (data.jets as JetRow[]) : [],
      sheetMetal: readSheetMetalKeep(data),
      ruins: Array.isArray(data.ruins) ? (data.ruins as RuinBlock[][]) : [],
      trees: Array.isArray(data.trees) ? (data.trees as TreeRow[]) : [],
      barrels: Array.isArray(data.barrels) ? (data.barrels as BarrelRow[]) : [],
      containers: Array.isArray(data.containers)
        ? (data.containers as ContainerRow[])
        : [],
      cranes: Array.isArray(data.cranes) ? (data.cranes as CraneRow[]) : [],
      dockHangars: Array.isArray(data.dockHangars)
        ? (data.dockHangars as DockHangarRow[])
        : [],
      boats: Array.isArray(data.boats) ? (data.boats as BoatRow[]) : [],
      props: Array.isArray(data.props) ? (data.props as PropRow[]) : [],
      shorts: Array.isArray(data.shorts) ? (data.shorts as GoneRow[]) : [],
      bags: Array.isArray(data.bags) ? (data.bags as GoneRow[]) : [],
      rails: Array.isArray(data.rails) ? (data.rails as RailRow[]) : [],
      pickets: projected
        ? sectionHealth(data.pickets)
        : Array.isArray(data.pickets)
          ? (data.pickets as boolean[][])
          : [],
      stakes: Array.isArray(data.stakes) ? (data.stakes as boolean[][]) : [],
      drops: Array.isArray(data.drops) ? (data.drops as DropRow[]) : [],
      bag: Array.isArray(data.bag)
        ? (data.bag as DropKind[] | DropKind[][])
        : [],
      enemyBag: Array.isArray(data.enemyBag)
        ? (data.enemyBag as DropKind[][])
        : null,
      infantry: data.infantry ?? null,
      diver: data.diver ?? null,
      armor: legacyArmor(data),
      boat: data.boat ?? null,
      helicopter: data.helicopter ?? null,
      bomber: data.bomber ?? null,
      chinook: data.chinook ?? null,
      cutter: data.cutter ?? null,
      truck: data.truck ?? null,
    };
  } catch {
    return null;
  }
}

function blank(march: March, fresh: boolean): Keep {
  return {
    v: 1,
    fresh,
    march,
    paused: false,
    help: false,
    choosing: pickChoosing(march),
    down: null,
    cleared: false,
    settled: false,
    clearWait: 0,
    clearHold: 0,
    angle: -5,
    hurt: 0,
    slain: 0,
    quota: 0,
    weapon: 'rifle',
    holdLeft: 0,
    ratio: 0.5,
    kneel: false,
    wall: [],
    fieldFacades: [],
    rocks: [],
    townSigns: [],
    jets: [],
    sheetMetal: [],
    ruins: [],
    trees: [],
    barrels: [],
    containers: [],
    cranes: [],
    dockHangars: [],
    boats: [],
    props: [],
    shorts: [],
    bags: [],
    rails: [],
    pickets: [],
    stakes: [],
    drops: [],
    bag: [],
    enemyBag: null,
    infantry: null,
    diver: null,
    armor: null,
    boat: null,
    helicopter: null,
    bomber: null,
    chinook: null,
    cutter: null,
    truck: null,
  };
}

/** Снапшот до переименования armorVehicle хранил поле tanks. */
function legacyArmor(data: Partial<Keep>): unknown {
  if (data.armor !== undefined && data.armor !== null) {
    return data.armor;
  }
  const row = readRecord(data);
  if (!row) {
    return null;
  }
  return row.tanks ?? null;
}

function sanitizeMarch(data: unknown): March | null {
  const march = marchFrom(data);
  const row = readRecord(data);
  if (
    !row ||
    typeof row.level !== 'number' ||
    typeof row.picture !== 'number'
  ) {
    return null;
  }
  if (!Number.isInteger(march.level) || !Number.isInteger(march.picture)) {
    return null;
  }
  if (march.level < 0 || march.level >= route.length) {
    return null;
  }
  const level = route[march.level];
  if (!level || march.picture < 0 || march.picture >= level.pictures.length) {
    return null;
  }
  if (march.difficulty !== null && !difficultyById(march.difficulty)) {
    return null;
  }
  return {
    ...march,
    score: count(march.score, 99_999_999),
    lives: count(march.lives, 30),
    grenades: count(march.grenades, 999),
    continues: Math.min(hud.continues, count(march.continues, hud.continues)),
  };
}

function count(value: unknown, max: number): number {
  const n = readNum(value);
  if (n === null || n < 0) {
    return 0;
  }
  return Math.min(max, Math.floor(n));
}

function ratioOf(value: unknown): number {
  const n = readNum(value);
  if (n === null) {
    return 0.5;
  }
  return Math.min(1, Math.max(0, n));
}

function sectionHealth(value: unknown): Record<string, number> {
  return Object.fromEntries(
    Object.entries(readRecord(value) ?? {}).filter(
      ([, hp]) => readNum(hp) !== null,
    ),
  ) as Record<string, number>;
}

function legacyWall(value: unknown, march: March): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: number[] = [];
  for (const item of value) {
    const n = readNum(item);
    if (n !== null) {
      out.push(n);
    }
  }
  // В старых снимках 1-1 после трёх каменных секций шла удалённая rust-1.
  if (march.level === 0 && march.picture === 0 && out.length === 7) {
    out.splice(3, 1);
  }
  return out;
}

function pickChoosing(_march: March): 'restart' | null {
  return null;
}

export function clearKeep(): void {
  const key = gameRuntime().keepKey;
  if (!key) {
    return;
  }
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Хранилище недоступно.
  }
}

/**
 * После Preloader: обновление вкладки возвращает бой, первый заход — меню.
 */
export function shouldResumeBattle(): boolean {
  const kept = readKeep();
  if (!kept || kept.fresh) {
    return false;
  }
  if (
    !gameRuntime().skipDifficultyMenu &&
    !difficultyById(kept.march.difficulty)
  ) {
    return false;
  }
  return true;
}
