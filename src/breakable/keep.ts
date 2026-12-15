import type { Keep } from '../keep';
import type { FieldBreakable } from './system';

/** Поля keep, которые ведут полевые ломаемые. */
export type FieldKeepKey =
  | 'fieldFacades'
  | 'rocks'
  | 'ruins'
  | 'townSigns'
  | 'jets'
  | 'sheetMetal'
  | 'trees'
  | 'barrels'
  | 'containers'
  | 'cranes'
  | 'dockHangars'
  | 'boats'
  | 'props'
  | 'shorts'
  | 'bags'
  | 'rails'
  | 'pickets'
  | 'stakes';

export type FieldKeepSlot = {
  key: FieldKeepKey;
  system: FieldBreakable;
  /** Нет поля в старой записи — подставить это. */
  empty?: unknown;
};

export function recallFieldKeep(
  slots: readonly FieldKeepSlot[],
  kept: Keep,
): void {
  for (const slot of slots) {
    const raw = kept[slot.key];
    if (raw === undefined && slot.empty !== undefined) {
      slot.system.recall(slot.empty);
      continue;
    }
    slot.system.recall(raw);
  }
}

export function noteFieldKeep(
  slots: readonly FieldKeepSlot[],
): Pick<Keep, FieldKeepKey> {
  const out: Record<string, unknown> = {};
  for (const slot of slots) {
    out[slot.key as string] = slot.system.note();
  }
  return out as Pick<Keep, FieldKeepSlot['key']>;
}
