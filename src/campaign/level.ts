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
 * grenade — сколько снимает один разрыв.
 */
type BossCore = {
  hp: number;
  score: number;
  grenade: number;
};

/** Чинук. gapMs — пауза между средней пушкой и крайними. */
export type ChinookBoss = BossCore & {
  kind: 'chinook';
  gapMs: number;
};

/**
 * Катер. gapMs — пауза от пушки до залпа ракет.
 * stillMs — после ракет стоит, потом снова идёт.
 * periodMs — отсчёт пушки, он начинается, когда катер уже идёт.
 */
export type CutterBoss = BossCore & {
  kind: 'cutter';
  gapMs: number;
  stillMs: number;
  periodMs: number;
};

/**
 * Грузовик. Те же паузы, что у катера.
 * gapMs — от конца очереди пулемёта до восьми ракет.
 * stillMs — после ракет стоит, потом снова едет.
 * periodMs — отсчёт пулемёта, он начинается, когда грузовик уже едет.
 */
export type TruckBoss = BossCore & {
  kind: 'truck';
  gapMs: number;
  stillMs: number;
  periodMs: number;
};

export type LevelBoss = ChinookBoss | CutterBoss | TruckBoss;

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
  /** Без поля — тема чинука, bossTheme. */
  bossTheme?: StageThemeClip;
};
