import { hud, type DropKind } from './constants';
import { type WeaponId } from './guns';
import { difficultyById } from './difficulty';
import { marchFrom, type March } from './campaign/march';
import { route } from './campaign/route';
import { gameRuntime } from './runtime';
import type { BarrelRow } from './barrels';
import { ObjectRow } from './types';

/**
 * Бой этой вкладки. Обновление страницы читает запись обратно.
 * Закрытая вкладка её стирает: слота и меню «продолжить» нет.
 * Смена картинки пишет заход заново, поле и ствол туда не входят.
 */
function keepKey(): string {
  return gameRuntime().keepKey;
}

export type HpPhase = { hp: number; phase: 'up' | 'scrap' | 'down' };
export type RockRow = { hp: number; phase: 'up' | 'scrap' };
export type TreeRow = { hp: number; whole: boolean; pile: boolean };
export type PropRow = { hp: number; alive: boolean };
export type GoneRow = { hp: number; gone: boolean };
export type RuinBlock = { hp: number; row: number };
export type RailRow = { hp: number; alive: boolean };
export type JetHit = { u: number; v: number; hole: boolean };
export type JetRow = {
  hp: number;
  up: boolean;
  hits: JetHit[];
  /** Попадания пули. Отверстие и вмятина — каждое десятое. */
  shots: number;
};
export type DropRow = { kind: DropKind; rx: number; ry: number };

export type Keep = {
  v: 1;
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
  wall: number[];
  houses: HpPhase[];
  kilns: HpPhase[];
  rocks: RockRow[];
  stairs: HpPhase[];
  arches: HpPhase[];
  statues: HpPhase[];
  townSigns: ObjectRow[];
  jets: JetRow[];
  generators: ObjectRow[];
  forklifts: ObjectRow[];
  ruins: RuinBlock[][];
  trees: TreeRow[];
  barrels: BarrelRow[];
  props: PropRow[];
  shorts: GoneRow[];
  bags: GoneRow[];
  rails: RailRow[];
  pickets: boolean[][];
  drops: DropRow[];
  /**
   * Хвост долей с объектов, включая пустые.
   * Старая запись — плоский остаток, без пустых долей.
   */
  bag: DropKind[][] | DropKind[];
  /** Хвост долей бонусов с врагов. null — запись ещё без этого поля. */
  enemyBag: DropKind[][] | null;
  infantry: unknown;
  enemies: unknown;
};

export function readNum(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

export function readRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

/** Смена картинки. Поле ещё не собрано, обновление откроет её с начала. */
export function storeFresh(march: March): void {
  storeKeep(blank(march, true));
}

export function storeKeep(keep: Keep): void {
  try {
    sessionStorage.setItem(keepKey(), JSON.stringify(keep));
  } catch {
    // Квота или закрытое хранилище. Бой в этой вкладке
    // просто не переживёт обновление.
  }
}

export function readKeep(): Keep | null {
  try {
    const raw = sessionStorage.getItem(keepKey());
    if (!raw) {
      return null;
    }
    const data = JSON.parse(raw) as Partial<Keep>;
    if (data.v !== 1) {
      return null;
    }
    const march = sanitizeMarch(data.march);
    if (!march) {
      return null;
    }
    return {
      v: 1,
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
      wall: numberList(data.wall),
      houses: Array.isArray(data.houses) ? (data.houses as HpPhase[]) : [],
      kilns: Array.isArray(data.kilns) ? (data.kilns as HpPhase[]) : [],
      rocks: Array.isArray(data.rocks) ? (data.rocks as RockRow[]) : [],
      stairs: Array.isArray(data.stairs) ? (data.stairs as HpPhase[]) : [],
      arches: Array.isArray(data.arches) ? (data.arches as HpPhase[]) : [],
      statues: Array.isArray(data.statues) ? (data.statues as HpPhase[]) : [],
      townSigns: Array.isArray(data.townSigns)
        ? (data.townSigns as ObjectRow[])
        : [],
      jets: Array.isArray(data.jets) ? (data.jets as JetRow[]) : [],
      generators: Array.isArray(data.generators)
        ? (data.generators as ObjectRow[])
        : [],
      forklifts: Array.isArray(data.forklifts)
        ? (data.forklifts as ObjectRow[])
        : [],
      ruins: Array.isArray(data.ruins) ? (data.ruins as RuinBlock[][]) : [],
      trees: Array.isArray(data.trees) ? (data.trees as TreeRow[]) : [],
      barrels: Array.isArray(data.barrels) ? (data.barrels as BarrelRow[]) : [],
      props: Array.isArray(data.props) ? (data.props as PropRow[]) : [],
      shorts: Array.isArray(data.shorts) ? (data.shorts as GoneRow[]) : [],
      bags: Array.isArray(data.bags) ? (data.bags as GoneRow[]) : [],
      rails: Array.isArray(data.rails) ? (data.rails as RailRow[]) : [],
      pickets: Array.isArray(data.pickets) ? (data.pickets as boolean[][]) : [],
      drops: Array.isArray(data.drops) ? (data.drops as DropRow[]) : [],
      bag: Array.isArray(data.bag)
        ? (data.bag as DropKind[] | DropKind[][])
        : [],
      enemyBag: Array.isArray(data.enemyBag)
        ? (data.enemyBag as DropKind[][])
        : null,
      infantry: data.infantry ?? null,
      enemies: data.enemies ?? null,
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
    houses: [],
    kilns: [],
    rocks: [],
    stairs: [],
    arches: [],
    statues: [],
    townSigns: [],
    jets: [],
    generators: [],
    forklifts: [],
    ruins: [],
    trees: [],
    barrels: [],
    props: [],
    shorts: [],
    bags: [],
    rails: [],
    pickets: [],
    drops: [],
    bag: [],
    enemyBag: null,
    infantry: null,
    enemies: null,
  };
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

function numberList(value: unknown): number[] {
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
  return out;
}

function pickChoosing(_march: March): 'restart' | null {
  return null;
}

export function clearKeep(): void {
  try {
    sessionStorage.removeItem(keepKey());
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
