import { BoatMark } from '../../../boats';
import { fieldMarks, type Picture } from '../../picture';
import { dockGround } from './dock';

/**
 * Полоса океана у горизонта, пиксели опорного поля.
 * На 3-3 та же полоса шире.
 */
const oceanPx = 10;

const boats: readonly BoatMark[] = [
  { kind: 'ship', x: 0.22, y: 0.03, horizon: true, firm: true, h: 50 },
  {
    kind: 'patrol',
    x: 0.48,
    y: 0.03,
    horizon: true,
    h: 30,
    yaw: 180,
    firm: true,
  },
  {
    kind: 'ship',
    x: 0.72,
    y: 0.03,
    horizon: true,
    yaw: 180,
    firm: true,
    h: 50,
  },
];

/**
 * 3-2. Тот же док, что 3-1.
 * У горизонта узкая полоса океана: пена и тёмный срез причала.
 * Граната на воде рвётся как на суше.
 */
export const picture: Picture = {
  id: '3-2',
  ground: dockGround(oceanPx, false),
  breakables: [...fieldMarks('boats', boats)],
  fences: [],
  drops: [],
  enemyDrops: [],
  wave: [],
};
