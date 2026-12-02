import type { DropKind } from '../constants';
import type { Rect } from '../layout';
import type { Ground } from './ground';
import type { BarrelMark } from '../barrels';
import type { FenceMark } from '../types/fence';
import type { HouseMark } from '../types/house';
import type { KilnMark } from '../types/kiln';
import type { RockMark } from '../types/rock';
import { picketTotal, type PicketMark } from '../types/picket';
import type { PropMark } from '../types/prop';
import type { RailMark } from '../types/rail';
import type { SandbagMark } from '../types/sandbag';
import type { ShortMark } from '../types/shortFence';
import type { ArchMark } from '../types/arch';
import type { RuinMark } from '../types/ruins';
import type { StatueMark } from '../types/statue';
import type { TownSignMark } from '../types/townSign';
import type { StairMark } from '../types/stair';
import type { JetMark } from '../types/jet';
import type { TreeMark } from '../types/tree';
import type { WaveOrder } from '../wave';
import { ForkliftMark } from '../gfx/forklifts';
import { GeneratorMark } from '../gfx/generators';

/**
 * Одна картинка маршрута. Фон рисует сцена из земли картинки.
 * Дорожка под солдатом — низ той же земли. Нет земли — поле и дорожка одной
 * заливкой.
 * Здесь дома, кусты и волна. Забор перед солдатом — свой список секций.
 * Короткий кирпич на траве и мешки на дороге стену не закрывают.
 */
export type Picture = {
  id: string;
  /** Своя земля. Нет — сцена заливает поле и дорожку одним цветом. */
  ground?: Ground;
  /** Пока сердца есть, попадание картинку не начинает заново. */
  boss: boolean;
  houses: readonly HouseMark[];
  props: readonly PropMark[];
  fences: readonly FenceMark[];
  shorts: readonly ShortMark[];
  sandbags: readonly SandbagMark[];
  /** Жерди вдоль дороги. Пустой список — забора на картинке нет. */
  rails: readonly RailMark[];
  /**
   * Бочки на поле. Пустой список — бочек нет.
   * Деревянная колется щепой и оставляет нижнюю половину.
   * Топливная: лист своими пикселями, искры, отверстия, круг взрыва,
   * остаются нижние 30%, с обреза идут пламя и дым.
   */
  barrels: readonly BarrelMark[];
  /** Печи на поле. Пустой список — печи нет. */
  kilns: readonly KilnMark[];
  /**
   * Камни на газоне. Пустой список — камня нет.
   * Очередь колет, граната разбивает сразу. Остаётся куча.
   */
  rocks: readonly RockMark[];
  /**
   * Лестница у стены. Пустой список — марша нет.
   * Очередь колет, четыре гранаты роняют. Стадии — трещины без дыр.
   */
  stairs: readonly StairMark[];
  /**
   * Каменная арка на газоне. Пустой список — арки нет.
   * Очередь колет, четыре гранаты роняют. Стадии — трещины без дыр.
   */
  arches: readonly ArchMark[];
  /**
   * Каменные статуи на газоне. Пустой список — статуй нет.
   * Очередь колет, четыре гранаты роняют. Трещины без дыр, остаётся 30%.
   */
  statues: readonly StatueMark[];
  /**
   * Знаки населённых пунктов. Пустой список — знаков нет.
   * Белый щит на двух трубах, с красной чертой или без неё.
   * Очередь колет и оставляет отверстия. Слом рвёт щит надвое и сыплет искры.
   * Бонус не роняет и в числе объектов списка не считается.
   */
  townSigns: readonly TownSignMark[];
  /**
   * Стена из средних квадратов одного фасада, без швов.
   * Пустой список — руин нет.
   * Блок ломается сам и разлетается кусками с пылью.
   * Верхние без опоры падают на нижний.
   * Пустой столбец оставляет кучу на подошве. Пулю она не держит.
   * Бонус не роняет и в числе объектов списка не считается.
   */
  ruins: readonly RuinMark[];
  /**
   * Деревья. Пустой список — деревьев нет.
   * Сухое и живое ставят один лист: пень на месте ствола, крона лежит рядом,
   * сторона зеркалится.
   */
  trees: readonly TreeMark[];
  /**
   * Самолёты. Пустой список — их нет.
   * Лёгкий и транспорт: очередь сыплет искры.
   * Отверстие и вмятина — каждое десятое попадание пули.
   * На нуле — взрыв, остов и несколько очагов с дымом.
   * Бонус берётся из списка картинки. Лист своими пикселями.
   */
  jets: readonly JetMark[];
  /**
   * Передвижной генератор. Пустой список — его нет.
   * Очередь сыплет искры. Разрыв снимает сразу.
   * Слом рвёт верх на куски, остаются нижние 30%, с обреза идут пламя и дым.
   * Бонус берётся из списка картинки. Лист своими пикселями.
   */
  generators: readonly GeneratorMark[];
  /**
   * Погрузчик. Пустой список — его нет.
   * Ломается как генератор: искры, разрыв сразу, верх на куски,
   * нижние 30%, пламя и дым с обреза. Лист своими пикселями.
   */
  forklifts: readonly ForkliftMark[];
  /** Штакетник. Пустой список — его на картинке нет. Секции считает кадр. */
  pickets: readonly PicketMark[];
  /**
   * Бонусы из домов, кустов, ящиков, короткого кирпича, мешков, заборов у
   * дороги, бочек, печей, камней, деревьев, самолётов, генератора,
   * погрузчика и секций штакетника.
   * Забор перед солдатом не роняет. Уцелевший дом, печь и прочее по пустой
   * полоске не роняют и не падают: кадр замирает как есть.
   * Длина любая: ноль, меньше объектов или больше них.
   * Слом забирает следующую долю. Пустая доля ничего не роняет.
   * Если записей больше, чем объектов, в одной доле несколько: все записи
   * выходят.
   * На каждую секцию штакетника сцена добавляет пачку: пролётов столько,
   * сколько толстых столбов на этом окне.
   * Бонусы врагов сюда не входят — у них свой список и свои правила.
   */
  drops: readonly DropKind[];
  /**
   * Бонусы с врагов. Длина любая: ноль, меньше волны или больше неё.
   * Убийство забирает следующую долю. Пустая доля ничего не роняет.
   * Если записей больше, чем врагов, в одной доле несколько: все записи
   * выходят.
   */
  enemyDrops: readonly DropKind[];
  wave: readonly WaveOrder[];
};

/**
 * Дома, кусты, ящики, короткий кирпич, мешки, заборы у дороги, бочки, печи,
 * камни, деревья, самолёты, генератор, погрузчик и секции штакетника.
 * Забор перед солдатом не считается.
 */
export function breakableCount(
  picture: Pick<
    Picture,
    | 'houses'
    | 'props'
    | 'shorts'
    | 'sandbags'
    | 'rails'
    | 'barrels'
    | 'kilns'
    | 'rocks'
    | 'stairs'
    | 'arches'
    | 'statues'
    | 'trees'
    | 'jets'
    | 'generators'
    | 'forklifts'
    | 'pickets'
  >,
  field: Rect,
): number {
  return (
    picture.houses.length +
    picture.props.length +
    picture.shorts.length +
    picture.sandbags.length +
    picture.rails.length +
    picture.barrels.length +
    picture.kilns.length +
    picture.rocks.length +
    picture.stairs.length +
    picture.arches.length +
    picture.statues.length +
    picture.trees.length +
    picture.jets.length +
    picture.generators.length +
    picture.forklifts.length +
    picketTotal(picture.pickets, field)
  );
}

/**
 * Список картинки и пачка на каждую секцию штакетника.
 * Пачки добираются здесь, а не в файле картинки: число столбов зависит от
 * ширины окна.
 */
export function bonusList(picture: Picture, field: Rect): readonly DropKind[] {
  const extra = picketTotal(picture.pickets, field);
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
