import { stageTheme2 } from '../../../constants';
import type { Level } from '../../level';
import { picture as lagoon } from './2_1';
import { picture as cove } from './2_2';

/** Пляж. Новая картинка — файл рядом и одна строка в списке. */
export const level: Level = {
  id: 'beach',
  pictures: [lagoon, cove],
  theme: stageTheme2,
};
