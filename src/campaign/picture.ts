import type { DropKind } from '../constants';
import type { Rect } from '../layout';
import type { Ground } from '../ground';
import type { FenceMark } from '../types';
import { picketTotal } from '../types';
import type { WaveOrder } from '../wave';
import {
  pictureBreakableTotal,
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
  /**
   * Дома, кусты, ящики, техника и прочее на поле.
   * Забор у ног сюда не кладут — только `fences`.
   * Пальма, куст, папоротник, камень, дерево, контейнер, кран,
   * портовый ангар и лодка с firm стоят здесь и не ломаются.
   */
  breakables: readonly PictureBreakable[];
  /** Забор перед солдатом. Секции — свой список. */
  fences: readonly FenceMark[];
  /**
   * Бонусы из домов, кустов, ящиков, короткого кирпича, мешков, заборов у
   * дороги, бочек, контейнеров, кранов, портовых ангаров, катеров,
   * кораблей, печей, камней, деревьев, самолётов, листовой техники и
   * секций штакетника. Слом роняет не больше одного.
   * Записей может быть больше, чем объектов: лишние не выпадают.
   * Забор перед солдатом не роняет. Уцелевший дом, печь и прочее по пустой
   * полоске не роняют и не падают: кадр замирает как есть.
   */
  drops: readonly DropKind[];
  /**
   * Бонусы с врагов. Длина любая: ноль, меньше волны или больше неё.
   * Убийство роняет не больше одного. Пустая доля ничего не роняет.
   * Лишние записи не выпадают.
   */
  enemyDrops: readonly DropKind[];
  wave: readonly WaveOrder[];
};

/** Только старый формат хранит ряд флагов без ID и границ пролётов. */
export function matchesPicketRows(
  picture: Picture,
  rows: boolean[][],
): boolean {
  const marks = pictureMarks(picture).pickets;
  return rows.every((row, index) => {
    const mark = marks[index];
    return (
      !!mark &&
      Array.isArray(row) &&
      (!mark.bays || mark.bays.length === row.length)
    );
  });
}

export function pictureMarks(picture: Picture): PictureFieldMarks {
  return splitBreakables(picture.breakables);
}

/**
 * Дома, кусты, ящики, короткий кирпич, мешки, заборы у дороги, бочки,
 * контейнеры, краны, портовые ангары, катера, корабли, печи, камни,
 * деревья, самолёты, листовая техника и секции штакетника.
 * Забор перед солдатом не считается.
 */
export function breakableCount(picture: Picture, field: Rect): number {
  return pictureBreakableTotal(pictureMarks(picture), field);
}

/**
 * Список картинки и пачка на каждую секцию штакетника.
 * Для Г+ считаем те же ID, что задают секции на поле.
 */
export function bonusList(picture: Picture, field: Rect): readonly DropKind[] {
  const { pickets } = pictureMarks(picture);
  const extra = picketTotal(pickets, field);
  if (extra === 0) {
    return picture.drops;
  }
  return [
    ...picture.drops,
    ...Array.from({ length: extra }, (): DropKind => 'grenades'),
  ];
}
