import { marchFrom, marchPicture, type March } from '../../campaign/march';
import { readKeep, storeFresh, type Keep } from '../../keep';
import { readLevelSearch, writeLevelSearch } from '../../levelSearch';
import { readRecord } from '../../fieldSnapshot';
import { difficultyById } from '../../difficulty';
import type { Picture } from '../../campaign/picture';
import { motionPicture, rangePicture } from '../../campaign/levels/1_village';
import { gameRuntime } from '../../runtime';

export type PlayInitSlice = {
  march: March;
  picture: Picture;
  kept: Keep | null;
  choosing: 'restart' | null;
  paused: boolean;
  helpOpen: boolean;
  rangeOpen: boolean;
  wantHelp: boolean;
  cleared: boolean;
  resumeClear: boolean;
  clearWait: number;
  clearHold: number;
  down: 'continue' | 'over' | null;
  deathSpent: boolean;
  handoff: March | null;
  settled: boolean;
  beaten: boolean;
  seated: boolean;
  keepTimer: number;
  /** «Продолжить» с босса. Волна последней картинки не выходит. */
  startBoss: boolean;
};

/**
 * scene.restart и «Продолжить» приносят заход.
 * Такой заход снимок вкладки не читает: поле собирается заново.
 * Первый запуск страницы захода не приносит, его читает вкладка.
 */
function isMarch(data: unknown): boolean {
  if (!data || typeof data !== 'object') {
    return false;
  }
  const row = data as Partial<March>;
  return typeof row.level === 'number' && typeof row.picture === 'number';
}

/** «Продолжить» с босса. Обычный заход этого флага не несёт. */
function resumeBoss(data: unknown): boolean {
  const row = readRecord(data);
  return row?.resumeBoss === true;
}

/**
 * Нуль жизней посреди падения ещё без надписи. После обновления сразу
 * «ДАЛЬШЕ».
 */
function deadHold(kept: Keep | null): 'continue' | 'over' | null {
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

/** Состояние кадра до create: маршрут, вкладка, пауза, смерть. */
export function bootstrapPlayInit(data?: object): PlayInitSlice {
  const handoff = isMarch(data);
  let kept = handoff ? null : readKeep();
  let march = handoff ? marchFrom(data) : kept ? kept.march : marchFrom(data);
  const urlSlot = gameRuntime().isRange ? readLevelSearch() : null;
  if (urlSlot) {
    const moved =
      march.level !== urlSlot.level || march.picture !== urlSlot.picture;
    if (moved) {
      march = { ...march, level: urlSlot.level, picture: urlSlot.picture };
      if (!handoff) {
        kept = null;
      }
    }
  }
  if (handoff && gameRuntime().isRange) {
    writeLevelSearch(march.level, march.picture);
  }
  const keptRecord = kept && !kept.fresh ? kept : null;
  const runtime = gameRuntime();
  const original = marchPicture(march);
  runtime.selectPicture(original.id);
  if (runtime.skipDifficultyMenu && !difficultyById(march.difficulty)) {
    march = { ...march, difficulty: runtime.defaultDifficulty };
  }
  if (handoff) {
    storeFresh(march);
  }
  const picture = runtime.motion11
    ? motionPicture
    : runtime.projectedVillage
      ? rangePicture
      : original;
  const dead = deadHold(keptRecord);
  let choosing: 'restart' | null = null;
  if (!dead) {
    choosing = keptRecord?.choosing === 'restart' ? 'restart' : null;
  }
  const resumeClear =
    keptRecord !== null && dead === null && keptRecord.cleared;
  const finished = resumeClear && (keptRecord?.settled ?? false);
  return {
    march,
    picture,
    kept: keptRecord,
    choosing,
    paused: keptRecord !== null && dead === null && keptRecord.paused,
    helpOpen: false,
    rangeOpen: false,
    wantHelp:
      keptRecord !== null &&
      keptRecord.help &&
      dead === null &&
      choosing === null,
    cleared: false,
    resumeClear,
    clearWait: keptRecord && !resumeClear ? keptRecord.clearWait : 0,
    clearHold: keptRecord?.clearHold ?? 0,
    down: dead,
    deathSpent: dead !== null,
    handoff: null,
    settled: finished,
    beaten: finished,
    seated: false,
    keepTimer: 0,
    startBoss: handoff && resumeBoss(data),
  };
}
