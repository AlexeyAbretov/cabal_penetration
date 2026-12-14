import { hud } from './constants';
import { difficultyById } from './difficulty';
import { marchFrom, type March } from './campaign/march';
import { route } from './campaign/route';
import { readNum, readRecord } from './fieldSnapshot';
import { gameRuntime } from './runtime';

/**
 * Незавершённый заход между вкладками.
 * Переход на картинку пишет её номер и заход.
 * Выход босса пишет, что продолжать надо с него.
 * «Продолжить» эту запись читает, снимок вкладки — нет.
 */
const resumeKey = 'cabal-resume';

export type Resume = {
  v: 1;
  boss: boolean;
  march: March;
};

/** Переход на картинку. Босс с этой записи ещё не выходил. */
export function storeLevelResume(march: March): void {
  if (gameRuntime().isRange) {
    return;
  }
  const clean = cleanMarch(march);
  if (!clean) {
    return;
  }
  write({ v: 1, boss: false, march: clean });
}

/** Босс вышел. Продолжение начнёт с последней картинки и с босса. */
export function storeBossResume(march: March): void {
  if (gameRuntime().isRange) {
    return;
  }
  const level = route[march.level];
  if (!level?.boss || level.pictures.length === 0) {
    return;
  }
  const clean = cleanMarch({
    ...march,
    picture: level.pictures.length - 1,
  });
  if (!clean) {
    return;
  }
  write({ v: 1, boss: true, march: clean });
}

/** Маршрут пройден. «Продолжить» на заставке больше не нужно. */
export function clearResume(): void {
  if (gameRuntime().isRange) {
    return;
  }
  try {
    localStorage.removeItem(resumeKey);
  } catch {
    // Хранилище недоступно.
  }
}

export function readResume(): Resume | null {
  try {
    const raw = localStorage.getItem(resumeKey);
    if (!raw) {
      return null;
    }
    const row = readRecord(JSON.parse(raw) as unknown);
    if (!row || row.v !== 1) {
      return null;
    }
    const march = cleanMarch(row.march);
    if (!march) {
      return null;
    }
    const level = route[march.level];
    if (row.boss === true && level?.boss) {
      return {
        v: 1,
        boss: true,
        march: { ...march, picture: level.pictures.length - 1 },
      };
    }
    return { v: 1, boss: false, march };
  } catch {
    return null;
  }
}

/**
 * Данные сцены для «Продолжить».
 * resumeBoss — вывести босса. Поле вкладки этот заход не читает.
 */
export function launchResume(slot: Resume): March & { resumeBoss?: boolean } {
  if (!slot.boss) {
    return slot.march;
  }
  return { ...slot.march, resumeBoss: true };
}

function write(slot: Resume): void {
  try {
    localStorage.setItem(resumeKey, JSON.stringify(slot));
  } catch {
    // Квота или закрытое хранилище.
  }
}

function cleanMarch(data: unknown): March | null {
  const row = readRecord(data);
  if (
    !row ||
    typeof row.level !== 'number' ||
    typeof row.picture !== 'number'
  ) {
    return null;
  }
  const march = marchFrom(data);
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
  if (!difficultyById(march.difficulty)) {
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
