import type { Level } from '../../level';
import { picture as opening } from './11';
import { picture as approach } from './12';
import { picture as airgate } from './13';
import { picture as apron } from './14';
import { villageBoss } from './boss';

export { motionPicture, rangePicture } from './11';

/** Деревня. Новая картинка — файл рядом и одна строка в списке. */
export const level: Level = {
  id: 'village',
  pictures: [opening, approach, airgate, apron],
  boss: villageBoss,
};
