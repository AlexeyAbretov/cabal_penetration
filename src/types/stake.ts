import { stake } from '../constants';
import { fieldScale, fitScale, type Rect } from '../layout';

/**
 * Забор из веток разной длины, с травой у подошвы.
 * Картинка ставит его как штакетник: край, длина, подошва.
 * Секция ломается сама. Трава остаётся, ветки становятся третью.
 * Бонус не роняет.
 */
export type StakeMark = {
  /** Левый край, доля ширины поля. */
  x: number;
  /**
   * Подошва.
   * Без floor: доля поля, 0 дальний край, 1 у дорожки.
   * С floor: пиксели над низом поля.
   */
  y: number;
  /** Длина, доля ширины поля. */
  span: number;
  /** Подошва в пикселях над низом поля, не доля. */
  floor?: boolean;
  /** Очки в момент слома секции. Нет — номинал забора. */
  score?: number;
};

export type StakeFrame = {
  x0: number;
  span: number;
  feet: number;
  height: number;
};

export type StakeBaySpan = {
  start: number;
  end: number;
};

/** Левый край, длина и высота самых длинных веток на этом поле. */
export function stakeFrame(mark: StakeMark, field: Rect): StakeFrame {
  const x0 = field.x + Math.round(mark.x * field.width);
  const x1 = field.x + Math.round((mark.x + mark.span) * field.width);
  const feet = mark.floor
    ? field.y + field.height - mark.y
    : field.y + Math.round(mark.y * field.height);
  const depth = mark.floor ? 1 : fieldScale(feet, field);
  const height = Math.round(stake.height * fitScale(field) * depth);
  return { x0, span: Math.max(0, x1 - x0), feet, height };
}

/** Шаг ветки. Реже, чем пиксель, плотнее штакетика. */
export function stakeStep(height: number): number {
  return Math.max(3, Math.round(height / 11));
}

/**
 * Пролёты одной длины. Короткий хвост после последнего — тоже секция.
 */
export function stakeBays(span: number, height: number): StakeBaySpan[] {
  if (span <= 0 || height < 8) {
    return [];
  }
  const period = stakeStep(height) * 8;
  const starts: number[] = [];
  for (let x = 0; x < span; x += period) {
    starts.push(x);
  }
  return starts.map((start, index) => ({
    start,
    end: index + 1 < starts.length ? starts[index + 1]! : span,
  }));
}
