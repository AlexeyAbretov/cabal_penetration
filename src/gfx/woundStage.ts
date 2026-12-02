import { grenade } from '../constants';

/**
 * Стадия трещин без дыр: сколько «гранатных долей» уже снято с HP.
 */
export function woundStage(hp: number, maxHp: number, blasts: number): number {
  const lost = maxHp - Math.max(0, hp);
  return Math.min(blasts - 1, Math.floor(lost / grenade.propHits));
}
