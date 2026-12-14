import type { Level } from './level';
import type { Picture } from './picture';
import { level as beach } from './levels/2_beach';
import { level as docks } from './levels/3_docks';
import { level as village } from './levels/1_village';

/** Порядок кампании. Новый уровень — папка и одна строка здесь. */
export const route: readonly Level[] = [village, beach, docks];

export function pictureAt(levelIndex: number, pictureIndex: number): Picture {
  const picture = route[levelIndex]?.pictures[pictureIndex];
  if (!picture) {
    throw new Error('В маршруте нет этой картинки.');
  }
  return picture;
}
