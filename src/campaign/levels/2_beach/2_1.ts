import type { Picture } from '../../picture';
import { lagoonGround } from './lagoon';

/**
 * Картинка 2-1. Пляж, небо, пруд и море слева от скалы.
 * Скала на правом горизонте — тот же мыс, что на 2-2 станет ближе.
 * Дома, деревья и стена сюда не входят.
 */
export const picture: Picture = {
  id: '2-1',
  ground: lagoonGround(),
  breakables: [],
  fences: [],
  drops: [],
  enemyDrops: [],
  wave: [],
};
