import type { DropKind } from './constants';

/**
 * Снимок объекта на поле для note/recall.
 * Не вкладка, не sessionStorage — только hp и фаза после перезагрузки страницы.
 */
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

export type UvHit = { u: number; v: number };

/** Целое число попаданий. Мусор и минус — ноль. */
export function readShots(value: unknown): number {
  const n = readNum(value);
  if (n === null || n < 0) {
    return 0;
  }
  return Math.floor(n);
}

/**
 * Список долей u/v на листе. `limit` обрезает хвост.
 * `extra` добавляет поля вроде отверстия самолёта.
 */
export function readHits<T extends UvHit>(
  value: unknown,
  limit: number,
  extra: (row: Record<string, unknown>, hit: UvHit) => T,
): T[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: T[] = [];
  for (const item of value) {
    const row = readRecord(item);
    if (!row) {
      continue;
    }
    const u = readNum(row.u);
    const v = readNum(row.v);
    if (u === null || v === null) {
      continue;
    }
    if (u < 0 || u > 1 || v < 0 || v > 1) {
      continue;
    }
    out.push(extra(row, { u, v }));
    if (out.length >= limit) {
      break;
    }
  }
  return out;
}
