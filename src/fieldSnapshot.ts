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
