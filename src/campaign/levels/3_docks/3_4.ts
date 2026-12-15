import type { BoatMark } from '../../../boats';
import { fieldMarks, type Picture } from '../../picture';
import { dockGround } from './dock';

/**
 * Полоса океана у горизонта, пиксели опорного поля.
 * Шире, чем на 3-3.
 */
const oceanPx = 40;

/**
 * Катер и корабль на воде. h — пиксели у дорожки, глубина уменьшает.
 * yaw 180 зеркалит лист: нос смотрит влево. firm не тонет.
 * Подошва — красная точка листа. Ниже неё корпус под водой.
 * Нет hp — шестнадцать попаданий, четыре гранаты топят.
 */
const boats: readonly BoatMark[] = [
  { kind: 'ship', x: 0.22, y: 0.14, horizon: true },
  { kind: 'patrol', x: 0.48, y: 0.11, horizon: true, h: 120, yaw: 180 },
  { kind: 'ship', x: 0.72, y: 0.15, horizon: true, yaw: 180 },
  { kind: 'patrol', x: 0.9, y: 0.08, horizon: true, h: 46, firm: true },
];

/**
 * 3-4. Тот же док, что 3-1.
 * У горизонта широкая полоса океана: пена и тёмный срез причала.
 * На воде сторожевой катер и корабль. Очередь колет, слом тонет.
 */
export const picture: Picture = {
  id: '3-4',
  ground: dockGround(oceanPx),
  breakables: [...fieldMarks('boats', boats)],
  fences: [],
  drops: ['grenades', 'machinegun', 'shotgun'],
  enemyDrops: [],
  wave: [],
};
