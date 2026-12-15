import type { Picture } from '../../picture';
import { dockGround } from './dock';

/**
 * Полоса океана у горизонта, пиксели опорного поля.
 * На 3-3 та же полоса шире.
 */
const oceanPx = 10;

/**
 * 3-2. Тот же док, что 3-1.
 * У горизонта узкая полоса океана: пена и тёмный срез причала.
 */
export const picture: Picture = {
  id: '3-2',
  ground: dockGround(oceanPx),
  breakables: [],
  fences: [],
  drops: [],
  enemyDrops: [],
  wave: [],
};
