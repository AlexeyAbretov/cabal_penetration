import type { Picture } from '../../picture';
import { coveGround } from './cove';

/**
 * Картинка 2-2. Море слева, мыс ближе, мелкая скала над водой.
 * Песок ниже слева и выше справа.
 * Дома, деревья и стена сюда не входят.
 */
export const picture: Picture = {
  id: '2-2',
  ground: coveGround(),
  breakables: [],
  fences: [],
  drops: [],
  enemyDrops: [],
  wave: [],
};
