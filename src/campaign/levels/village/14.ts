import type { Picture } from '../../picture';
import { apronGround } from './apron';

/**
 * 1-4. Аэродром. Небо, горы, газон у горизонта, бетон площадки.
 * Здания заднего плана врисованы в землю: ангар с зелёной крышей,
 * казарма, дальний корпус, вышка, ряд сараев и кусты между ними.
 * Защитной стены, техники и жёлтых ящиков пока нет.
 * Волна пустая: бомбардировщик ещё не заведён.
 */
const wall = [false, false, false, false, false, false, false, false] as const;

/** Картинка 1-4. Фон площадки, без боя. */
export const picture: Picture = {
  id: '1-4',
  boss: false,
  ground: apronGround(),
  wall,
  houses: [],
  props: [],
  fences: [],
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
