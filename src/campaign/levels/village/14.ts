import type { Picture } from '../../picture';
import type { FenceMark } from '../../../types/fence';
import { apronGround } from './apron';

/**
 * 1-4. Аэродром. Небо, горы, газон у горизонта, бетон площадки.
 * Здания заднего плана врисованы в землю: ангар с зелёной крышей,
 * казарма, дальний корпус, вышка, ряд сараев и кусты между ними.
 * Перед солдатом деревянные ящики своей ширины, уже сдвинутые встык.
 * Четыре прижаты к левому краю, пять к правому. Дыра между ними пустая.
 * Техники и жёлтых ящиков пока нет.
 * Волна пустая: бомбардировщик ещё не заведён.
 */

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
  pickets: [],
  drops: [],
  enemyDrops: [],
  wave: [],
};
