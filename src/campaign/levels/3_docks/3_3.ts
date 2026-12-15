import type { Picture } from '../../picture';
import { dockGround } from './dock';

/**
 * Полоса океана у горизонта, пиксели опорного поля.
 * Шире, чем на 3-2.
 */
const oceanPx = 18;

/**
 * 3-3. Тот же док, что 3-1.
 * У горизонта широкая полоса океана: пена и тёмный срез причала.
 */
export const picture: Picture = {
  id: '3-3',
  ground: dockGround(oceanPx),
  breakables: [],
  fences: [],
  drops: [],
  enemyDrops: [],
  wave: [],
};
