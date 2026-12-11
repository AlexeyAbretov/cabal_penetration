import type { PropMark, RockMark } from '../../../types';
import { fieldMarks, type Picture } from '../../picture';
import { gladeGround } from './glade';

const props: readonly PropMark[] = [
  { kind: 'palm', x: 0.05, y: 0.03, w: 20, h: 176, lean: 'left', firm: true },
  { kind: 'palm', x: 0.1, y: 0.03, w: 20, h: 176, lean: 'right', firm: true },
  { kind: 'palm', x: 0.15, y: 0.03, w: 20, h: 176, lean: 'left', firm: true },
  { kind: 'palm', x: 0.2, y: 0.03, w: 20, h: 176, lean: 'right', firm: true },
  { kind: 'palm', x: 0.15, y: 0.03, w: 20, h: 176, lean: 'left', firm: true },
  {
    kind: 'palm',
    x: 0.25,
    y: 0.03,
    w: 20,
    h: 176,
    lean: 'left',
    bow: 2,
    firm: true,
  },
  {
    kind: 'palm',
    x: 0.25,
    y: 0.03,
    w: 20,
    h: 176,
    lean: 'right',
    bow: 2,
    firm: true,
  },
  { kind: 'bush', x: 0.42, y: 0.1, w: 100, h: 70, firm: true },
  { kind: 'bush', x: 0.45, y: 0.1, w: 100, h: 100, firm: true },
  { kind: 'bush', x: 0.5, y: 0.1, w: 100, h: 70, firm: true },
  { kind: 'bush', x: 0.55, y: 0.1, w: 100, h: 80, firm: true },
  { kind: 'bush', x: 0.6, y: 0.1, w: 100, h: 100, firm: true },
  { kind: 'bush', x: 0.65, y: 0.1, w: 100, h: 90, firm: true },
  { kind: 'bush', x: 0.7, y: 0.1, w: 100, h: 100, firm: true },
  { kind: 'bush', x: 0.75, y: 0.1, w: 100, h: 80, firm: true },
  { kind: 'bush', x: 0.8, y: 0.1, w: 100, h: 70, firm: true },
  { kind: 'bush', x: 0.85, y: 0.1, w: 100, h: 80, firm: true },
  { kind: 'bush', x: 0.9, y: 0.1, w: 100, h: 100, firm: true },
  { kind: 'bush', x: 0.95, y: 0.1, w: 100, h: 80, firm: true },
];

const rocks: readonly RockMark[] = [
  { kind: 'facet', x: 0.3, y: 0.05, firm: true },
  { kind: 'beach', x: 0.5, y: 0.45, w: 60, h: 40 },
  { kind: 'beach', x: 0.35, y: 0.6, w: 80, h: 60 },
  { kind: 'beach', x: 0.7, y: 0.75 },
];

/**
 * Картинка 2-3. Земля: песок, газон и извилистая дорога.
 * Слева от дороги на горизонте вилла с открытой террасой.
 * Под ней узкая кромка воды до правого края.
 * Скалы как на 2-2: шапка зелёная, нижние две трети в зелени.
 */
export const picture: Picture = {
  id: '2-3',
  ground: gladeGround(),
  breakables: [...fieldMarks('props', props), ...fieldMarks('rocks', rocks)],
  fences: [],
  drops: [],
  enemyDrops: [],
  wave: [],
};
