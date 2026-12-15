import { stageTheme3 } from '../../../constants';
import type { Level } from '../../level';
import { picture as dock } from './3_1';
import { picture as dockNarrow } from './3_2';
import { picture as dockWide } from './3_3';
import { picture as dockFinal } from './3_4';

/** Док. Новая картинка — файл рядом и одна строка в списке. */
export const level: Level = {
  id: 'docks',
  pictures: [dock, dockNarrow, dockWide, dockFinal],
  theme: stageTheme3,
};
