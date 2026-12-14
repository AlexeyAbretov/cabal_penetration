import { bossTheme2, stageTheme2 } from '../../../constants';
import type { Level } from '../../level';
import { picture as lagoon } from './2_1';
import { picture as cove } from './2_2';
import { picture as glade } from './2_3';
import { picture as lake } from './2_4';
import { beachBoss } from './boss';

export { lakeKeelShare } from './lake';

/** Пляж. Новая картинка — файл рядом и одна строка в списке. */
export const level: Level = {
  id: 'beach',
  pictures: [lagoon, cove, glade, lake],
  theme: stageTheme2,
  bossTheme: bossTheme2,
  boss: beachBoss,
};
