import { BarrelMark } from '../../../barrels';
import type { BoatMark } from '../../../boats';
import { ContainerMark } from '../../../containers';
import { CraneMark } from '../../../cranes';
import { DockHangarMark } from '../../../dockHangars';
import {
  BomberGroup,
  BtrGroup,
  HelicopterGroup,
  InfantryGroup,
  TankGroup,
} from '../../../wave';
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
  { kind: 'patrol', x: 0.9, y: 0, horizon: true, h: 46, firm: true },
];

const infantryWave: readonly InfantryGroup[] = [
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.2, near: 0.6 },
    step: { min: 380, max: 980 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0.2, near: 0.6 },
    step: { min: 420, max: 1100 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 3,
    from: 'left',
    band: { far: 0.2, near: 0.6 },
    step: { min: 360, max: 920 },
    gap: { min: 2400, max: 4000 },
  },
  {
    kind: 'infantry',
    count: 3,
    from: 'right',
    band: { far: 0.2, near: 0.6 },
    step: { min: 400, max: 1000 },
    gap: { min: 2600, max: 4200 },
  },
];

const dockHangars: readonly DockHangarMark[] = [{ x: 0.15, y: 0.65, h: 130 }];

const cranes: readonly CraneMark[] = [
  { kind: 'right', x: 0.7, y: 0.4, yaw: 180 },
  { kind: 'right', x: 0.85, y: 0.4, yaw: 180 },
];

const barrels: readonly BarrelMark[] = [
  { kind: 'waste', x: 0.3, y: 0.7 },
  { kind: 'waste', x: 0.35, y: 0.7 },
  { kind: 'waste', x: 0.4, y: 0.7 },
  { kind: 'waste', x: 0.8, y: 0.7 },
  { kind: 'waste', x: 0.83, y: 0.7 },
  { kind: 'fuel', x: 0.62, y: 0.82 },
  { kind: 'fuel', x: 0.65, y: 0.82 },
  { kind: 'fuel', x: 0.68, y: 0.82 },
  { kind: 'fuel', x: 0.71, y: 0.82 },
];

const containers: readonly ContainerMark[] = [
  { turn: 'end', variant: 0, x: 0.5, y: 0.5 },
  { turn: 'end', variant: 0, x: 0.6, y: 0.5 },
];

const tankWave: TankGroup = {
  kind: 'tank',
  count: 3,
  band: { far: 0.3, near: 0.4 },
  gap: { min: 1600, max: 2800 },
};

const btrWave: BtrGroup = {
  kind: 'btr',
  count: 3,
  band: { far: 0.2, near: 0.5 },
  gap: { min: 1600, max: 2800 },
};

/** Два вертолёта в небе. Ракеты — в точку, где стоит солдат. */
const heliWave: HelicopterGroup = {
  kind: 'helicopter',
  count: 6,
  band: { far: 0.28, near: 0.68 },
  gap: { min: 2200, max: 3800 },
  afterWaves: 2,
};

/** Десять заходов бомбардировщика. Число заходов — count. */
const bomberWave: BomberGroup = {
  kind: 'bomber',
  count: 10,
  gap: { min: 5200, max: 8400 },
};

/**
 * 3-4. Тот же док, что 3-1.
 * У горизонта широкая полоса океана: пена и тёмный срез причала.
 * На воде сторожевой катер и корабль. Очередь колет, слом тонет.
 */
export const picture: Picture = {
  id: '3-4',
  ground: dockGround(oceanPx),
  breakables: [
    ...fieldMarks('boats', boats),
    ...fieldMarks('dockHangars', dockHangars),
    ...fieldMarks('cranes', cranes),
    ...fieldMarks('barrels', barrels),
    ...fieldMarks('containers', containers),
  ],
  fences: [
    { kind: 'square', x: 0.024 },
    { kind: 'square', x: 0.074 },
    { kind: 'square', x: 0.123 },
    { kind: 'square', x: 0.173 },
    { kind: 'square', x: 0.225 },
    { kind: 'concrete', x: 0.8 },
    { kind: 'concrete', x: 0.85 },
    { kind: 'concrete', x: 0.9 },
    { kind: 'concrete', x: 0.95 },
    { kind: 'concrete', x: 1 },
  ],
  drops: [
    'machinegun',
    'machinegun',
    'shotgun',
    'shotgun',
    'grenades',
    'grenades',
    'grenades',
    'grenades',
    'star',
    'medal',
    'medal',
    'bonus',
    'bonus',
    'bonus',
    'ton',
    'ton',
    'ton',
    'ton',
  ],
  enemyDrops: [
    'machinegun',
    'machinegun',
    'shotgun',
    'shotgun',
    'grenades',
    'grenades',
    'grenades',
    'grenades',
    'star',
    'medal',
    'medal',
    'bonus',
    'ton',
  ],
  wave: [...infantryWave, tankWave, btrWave, heliWave, bomberWave],
};
