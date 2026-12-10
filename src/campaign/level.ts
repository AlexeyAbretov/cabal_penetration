import type { Picture } from './picture';

/** Запись темы уровня: ключ, путь в public/, громкость. */
export type StageThemeClip = {
  readonly key: string;
  readonly url: string;
  readonly volume: number;
};

/**
 * Босс уровня. Выходит на последней картинке, когда полоска ENEMY пустеет.
 * Жизни — до множителя сложности. Очки в момент гибели полоску не едят.
 * gapMs — пауза между средней пушкой и крайними.
 * grenade — сколько снимает один разрыв.
 */
export type LevelBoss = {
  kind: 'chinook';
  hp: number;
  score: number;
  gapMs: number;
  grenade: number;
};

/**
 * Папка уровня собирает свои картинки здесь.
 * Босс, если он есть, выходит на последней картинке после пустой полоски.
 */
export type Level = {
  id: string;
  pictures: readonly Picture[];
  boss?: LevelBoss;
  /** Без поля — тема деревни, stageTheme. */
  theme?: StageThemeClip;
};
