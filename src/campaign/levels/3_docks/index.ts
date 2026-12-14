import { stageTheme3 } from '../../../constants';
import type { Level } from '../../level';
import { picture as dock } from './3_1';

/** Док. Новая картинка — файл рядом и одна строка в списке. */
export const level: Level = {
  id: 'docks',
  pictures: [dock],
  theme: stageTheme3,
};
