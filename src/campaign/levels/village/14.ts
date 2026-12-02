import type { Picture } from '../../picture';
import type { BarrelMark } from '../../../types/barrel';
import type { FenceMark } from '../../../types/fence';
import type { JetMark } from '../../../types/jet';
import type { PropMark } from '../../../types/prop';
import { apronGround } from './apron';

/**
 * 1-4. Аэродром. Небо, горы, газон у горизонта, бетон площадки.
 * Здания заднего плана врисованы в землю: ангар с зелёной крышей,
 * казарма, дальний корпус, вышка, ряд сараев и кусты между ними.
 * Перед солдатом деревянные ящики своей ширины.
 * У каждого своя середина на дорожке. Дыра между рядами пустая.
 * В глубине бетона одна жёлтая стопка. Лист своими пикселями.
 * На бетоне пара топливных бочек своим листом, между рядами лёгких.
 * На бетоне лёгкие самолёты по краям и один транспортный.
 * Транспорт — верхний центр бетона, нос влево, лист своими пикселями.
 * Волна пустая: бомбардировщик ещё не заведён.
 */

/**
 * Лёгкие по краям. Транспорт — верхний центр бетона, сразу под газоном.
 * Нос на листе слева. Подошва — доля опорного поля вниз от горизонта.
 */
const jets: readonly JetMark[] = [
  { face: 'left', x: 0.1, y: 0.7 },
  { face: 'left', x: 0.1, y: 0.9 },
  { face: 'right', x: 0.78, y: 0.7 },
  { face: 'right', x: 0.78, y: 0.9 },
  { kind: 'transport', face: 'left', x: 0.5, y: 0.2 },
];

/**
 * Ящики на дорожке. x — доля ширины, середина ящика.
 * Соседние в ряду стоят встык и чередуют кучи.
 */
const fences: readonly FenceMark[] = [
  { kind: 'wooden', x: 0.035 },
  { kind: 'wooden', x: 0.104 },
  { kind: 'wooden', x: 0.172 },
  { kind: 'wooden', x: 0.24 },
  { kind: 'wooden', x: 0.309 },
  { kind: 'wooden', x: 0.377 },
  { kind: 'wooden', x: 0.486 },
  { kind: 'wooden', x: 0.555 },
  { kind: 'wooden', x: 0.623 },
  { kind: 'wooden', x: 0.691 },
  { kind: 'wooden', x: 0.76 },
  { kind: 'wooden', x: 0.828 },
  { kind: 'wooden', x: 0.896 },
  { kind: 'wooden', x: 0.965 },
];

/**
 * Одна стопка в глубине бетона, левее транспорта.
 * Подошва — доля опорного поля вниз от горизонта.
 */
const props: readonly PropMark[] = [
  { kind: 'supply', x: 0.38, y: 0.34, w: 54, h: 42 },
  { kind: 'supply', x: 0.6, y: 0.15, w: 30, h: 24 },
];

/**
 * Пара топливных бочек на бетоне. Лист своими пикселями.
 * Левая у левой кучи, правая у правой, над ящиками и между рядами лёгких:
 * самолёты по краям их не накрывают.
 * Подошва — доля опорного поля вниз от горизонта.
 */
const barrels: readonly BarrelMark[] = [
  { kind: 'fuel', x: 0.12, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.15, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.17, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.92, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.96, y: 0.82, horizon: true },
];

/** Картинка 1-4. Фон площадки, без боя. */
export const picture: Picture = {
  id: '1-4',
  boss: false,
  ground: apronGround(),
  houses: [],
  props,
  fences,
  shorts: [],
  sandbags: [],
  rails: [],
  barrels,
  kilns: [],
  rocks: [],
  stairs: [],
  arches: [],
  statues: [],
  townSigns: [],
  ruins: [],
  trees: [],
  jets,
  pickets: [],
  /**
   * Восемь записей на одиннадцать объектов: стопка, пять бочек
   * и пять самолётов. Три слома ничего не роняют.
   */
  drops: [
    'grenades',
    'medal',
    'star',
    'ton',
    'fivek',
    'bonus',
    'grenades',
    'grenades',
  ],
  enemyDrops: [],
  wave: [],
};
