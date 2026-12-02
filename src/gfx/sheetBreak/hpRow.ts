import { readNum, readRecord } from '../../fieldSnapshot';

export type HpAliveUnit = {
  hp: number;
  alive: boolean;
};

export function noteHpAlive(
  units: readonly HpAliveUnit[],
): { hp: number; alive: boolean }[] {
  return units.map((unit) => ({ hp: unit.hp, alive: unit.alive }));
}

export function recallHpAlive(
  units: HpAliveUnit[],
  data: unknown,
  maxHp: (index: number) => number,
): void {
  if (!Array.isArray(data)) {
    return;
  }
  data.forEach((item, index) => {
    const unit = units[index];
    const row = readRecord(item);
    if (!unit || !row) {
      return;
    }
    const cap = maxHp(index);
    const hp = readNum(row.hp);
    if (hp !== null) {
      unit.hp = Math.min(cap, Math.max(0, hp));
    }
    if (row.alive === false) {
      unit.alive = false;
      unit.hp = 0;
    }
  });
}
