import { readNum, readRecord, type GoneRow } from '../../fieldSnapshot';

/** Листовой объект с hp и кучей после ролика. */
export type GoneRowUnit = {
  hp: number;
  flash: number;
  alive: boolean;
  breaking: boolean;
  gone: boolean;
};

export function noteGoneRow(units: readonly GoneRowUnit[]): GoneRow[] {
  return units.map((unit) => ({ hp: unit.hp, gone: !unit.alive }));
}

/** Сломанный — сразу куча; ролик после F5 не крутится. */
export function recallGoneRow(
  units: GoneRowUnit[],
  data: unknown,
  maxHp: number,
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
    if (row.gone === true) {
      unit.alive = false;
      unit.gone = true;
      unit.breaking = false;
      unit.hp = 0;
      return;
    }
    const hp = readNum(row.hp);
    if (hp !== null) {
      unit.hp = Math.min(maxHp, Math.max(0, hp));
    }
  });
}

export function stepGoneFlash(
  units: readonly GoneRowUnit[],
  delta: number,
): void {
  for (const unit of units) {
    unit.flash = Math.max(0, unit.flash - delta);
  }
}
