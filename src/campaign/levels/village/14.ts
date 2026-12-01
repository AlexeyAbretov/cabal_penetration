import type { Picture } from '../../picture';
import type { FenceMark } from '../../../types/fence';
import type { JetMark } from '../../../types/jet';
import { apronGround } from './apron';

/**
 * 1-4. Аэродром. Небо, горы, газон у горизонта, бетон площадки.
 * Здания заднего плана врисованы в землю: ангар с зелёной крышей,
 * казарма, дальний корпус, вышка, ряд сараев и кусты между ними.
 * Перед солдатом деревянные ящики своей ширины, уже сдвинутые встык.
 * Четыре прижаты к левому краю, пять к правому. Дыра между ними пустая.
 * Жёлтых ящиков и боевой техники нет.
 * На бетоне два лёгких самолёта: левый дальше и носом влево,
 * правый ближе и носом вправо.
 * Волна пустая: бомбардировщик ещё не заведён.
 */

/**
 * Левый дальше, нос влево. Правый ближе, нос вправо.
 * Подошва — доля опорного поля вниз от горизонта, уже на бетоне.
 */
const jets: readonly JetMark[] = [
  { face: 'left', x: 0.1, y: 0.7 },
  { face: 'left', x: 0.1, y: 0.9 },
  { face: 'right', x: 0.78, y: 0.7 },
  { face: 'right', x: 0.78, y: 0.9 },
];

/** Четыре ящика слева и пять справа. Соседние чередуют кучи. */
const fences: readonly FenceMark[] = [
  { kind: 'wooden', count: 6, edge: 'start' },
  { kind: 'wooden', count: 8, edge: 'end' },
];

/** Картинка 1-4. Фон площадки, без боя. */
export const picture: Picture = {
  id: '1-4',
  boss: false,
  ground: apronGround(),
  houses: [],
  props: [],
  fences,
  shorts: [],
  sandbags: [],
  rails: [],
  barrels: [],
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
  drops: ['grenades', 'medal', 'star', 'ton'],
  enemyDrops: [],
  wave: [],
};
