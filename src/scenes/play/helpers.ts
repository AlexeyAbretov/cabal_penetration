import type { March } from '../../campaign/march';
import type { Keep } from '../../keep';
import { readRangeSettings } from '../../rangeSettings';
import { gameRuntime } from '../../runtime';
import type { FenceKind, FenceMark } from '../../types';

export function fenceKinds(marks: readonly FenceMark[]): FenceKind[] {
  return [...new Set(marks.map((mark) => mark.kind))];
}

/** Полигон с бессмертием: пуля доходит, жизни не снимает. */
export function rangeImmortal(): boolean {
  return gameRuntime().isRange && readRangeSettings().immortal;
}

/**
 * scene.restart приносит заход. Первый запуск страницы — нет, его читает
 * вкладка.
 */
export function isMarch(data: unknown): boolean {
  if (!data || typeof data !== 'object') {
    return false;
  }
  const row = data as Partial<March>;
  return typeof row.level === 'number' && typeof row.picture === 'number';
}

/**
 * Нуль жизней посреди падения ещё без надписи. После обновления сразу «ДАЛЬШЕ».
 */
export function deadHold(kept: Keep | null): 'continue' | 'over' | null {
  if (!kept) {
    return null;
  }
  if (kept.down) {
    return kept.down;
  }
  if (kept.cleared || kept.choosing !== null || kept.march.lives > 0) {
    return null;
  }
  return kept.march.continues > 0 ? 'continue' : 'over';
}
