import type { DropKind } from '../constants';
import type { Rect } from '../layout';
import type { Ground } from '../ground';
import type { FenceMark } from '../types';
import { pictureBreakableTotal } from '../breakable';
import { picketTotal } from '../types';
import type { WaveOrder } from '../wave';
import {
  splitBreakables,
  type PictureBreakable,
  type PictureFieldMarks,
} from './breakables';

export {
  fieldMark,
  fieldMarks,
  splitBreakables,
  type PictureBreakable,
  type PictureBreakableEntry,
  type PictureFieldMarkKey,
  type PictureFieldMarkMap,
  type PictureFieldMarks,
} from './breakables';

/**
 * Одна картинка маршрута. Фон рисует сцена из земли картинки.
 * Полевые марки — в `breakables`. Квота ENEMY — `PICTURE_BREAKABLE_KEYS`.
 * Дорожка под солдатом — низ той же земли. Нет земли — поле и дорожка одной
 * заливкой.
 * Забор перед солдатом — `fences`. Короткий кирпич на траве и мешки на дороге
 * стену не закрывают.
 */
export type Picture = {
  id: string;
  /** Своя земля. Нет — сцена заливает поле и дорожку одним цветом. */
  ground?: Ground;
  /** Пока сердца есть, попадание картинку не начинает заново. */
  boss: boolean;
  /**
   * Дома, кусты, ящики, техника и прочее на поле.
   * Забор у ног сюда не кладут — только `fences`.
   */
  breakables: readonly PictureBreakable[];
  /** Забор перед солдатом. Секции — свой список. */
  fences: readonly FenceMark[];
  /**
   * Бонусы из домов, кустов, ящиков, короткого кирпича, мешков, заборов у
   * дороги, бочек, печей, камней, деревьев, самолётов, листовой техники
   * и секций штакетника.
   * Забор перед солдатом не роняет. Уцелевший дом, печь и прочее по пустой
   * полоске не роняют и не падают: кадр замирает как есть.
   */
  drops: readonly DropKind[];
  /**
   * Бонусы с врагов. Длина любая: ноль, меньше волны или больше неё.
   * Убийство забирает следующую долю. Пустая доля ничего не роняет.
   */
  enemyDrops: readonly DropKind[];
  wave: readonly WaveOrder[];
};

export function pictureMarks(picture: Picture): PictureFieldMarks {
  return splitBreakables(picture.breakables);
}

/**
 * Дома, кусты, ящики, короткий кирпич, мешки, заборы у дороги, бочки, печи,
 * камни, деревья, самолёты, листовая техника и секции штакетника.
 * Забор перед солдатом не считается.
 */
export function breakableCount(picture: Picture, field: Rect): number {
  return pictureBreakableTotal(pictureMarks(picture), field);
}

/**
 * Список картинки и пачка на каждую секцию штакетника.
 * Пачки добираются здесь, а не в файле картинки: число столбов зависит от
 * ширины окна.
 */
export function bonusList(picture: Picture, field: Rect): readonly DropKind[] {
  const marks = pictureMarks(picture);
  const extra = picketTotal(marks.pickets, field);
  if (extra === 0) {
    return picture.drops;
  }
  return [
    ...picture.drops,
    ...Array.from({ length: extra }, (): DropKind => 'grenades'),
  ];
}

/**
 * Папка уровня собирает свои картинки здесь. Четыре сцены и босс — когда они
 * написаны.
 */
export type Level = {
  id: string;
  pictures: readonly Picture[];
};
