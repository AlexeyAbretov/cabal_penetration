import { BoatMark } from '../../../boats';
import { FenceMark } from '../../../types';
import { fieldMarks, type Picture } from '../../picture';
import { dockGround } from './dock';

/**
 * Полоса океана у горизонта, пиксели опорного поля.
 * Шире, чем на 3-2.
 */
const oceanPx = 18;

const boats: readonly BoatMark[] = [
  { kind: 'ship', x: 0.22, y: 0.05, horizon: true, firm: true, h: 100 },
  {
    kind: 'patrol',
    x: 0.48,
    y: 0.05,
    horizon: true,
    h: 80,
    yaw: 180,
    firm: true,
  },
  {
    kind: 'ship',
    x: 0.72,
    y: 0.05,
    horizon: true,
    yaw: 180,
    firm: true,
    h: 100,
  },
];

const fences: readonly FenceMark[] = [
  { kind: 'wooden', x: 0.035 },
  { kind: 'wooden', x: 0.104 },
  { kind: 'wooden', x: 0.172 },
  { kind: 'wooden', x: 0.24 },
  { kind: 'wooden', x: 0.309 },
  { kind: 'wooden', x: 0.377 },
  { kind: 'wooden', x: 0.486 },
  { kind: 'wooden', x: 0.555 },
  { kind: 'wooden', x: 0.623 },
  { kind: 'wooden', x: 0.691 },
  { kind: 'wooden', x: 0.76 },
  { kind: 'wooden', x: 0.828 },
  { kind: 'wooden', x: 0.896 },
  { kind: 'wooden', x: 0.965 },
];

/**
 * 3-3. Тот же док, что 3-1.
 * У горизонта широкая полоса океана: пена и тёмный срез причала.
 * Граната на воде рвётся как на суше.
 */
export const picture: Picture = {
  id: '3-3',
  ground: dockGround(oceanPx, false),
  breakables: [...fieldMarks('boats', boats)],
  fences,
  drops: [],
  enemyDrops: [],
  wave: [],
};
