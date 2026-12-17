import { BarrelMark } from '../../../barrels';
import { BoatMark } from '../../../boats';
import { ContainerMark } from '../../../containers';
import { CraneMark } from '../../../cranes';
import { DockHangarMark } from '../../../dockHangars';
import { FenceMark } from '../../../types';
import {
  InfantryGroup,
  TankGroup,
  BtrGroup,
  HelicopterGroup,
  BomberGroup,
} from '../../../wave';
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

const dockHangars: readonly DockHangarMark[] = [
  { x: 0.15, y: 0.55, h: 130 },
  { x: 0.4, y: 0.65, h: 130 },
  { x: 0.15, y: 0.07, h: 40, firm: true },
];

const cranes: readonly CraneMark[] = [
  { kind: 'right', x: 0.7, y: 0.05, yaw: 180, firm: true, h: 80 },
  { kind: 'right', x: 0.75, y: 0.05, yaw: 180, firm: true, h: 80 },
  { kind: 'right', x: 0.9, y: 0.2 },
];

const containers: readonly ContainerMark[] = [
  { turn: 'end', variant: 0, x: 0.7, y: 0.4 },
  { turn: 'end', variant: 3, x: 0.8, y: 0.5 },
  { turn: 'end', variant: 3, x: 0.9, y: 0.5 },
  {
    turn: 'end',
    variant: 0,
    x: 0.6,
    y: 0.05,
    firm: true,
    h: 30,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 0,
    x: 0.63,
    y: 0.05,
    firm: true,
    h: 30,
    smooth: false,
  },
];

const barrels: readonly BarrelMark[] = [
  { kind: 'waste', x: 0.8, y: 0.7 },
  { kind: 'waste', x: 0.83, y: 0.7 },
  { kind: 'fuel', x: 0.62, y: 0.82 },
  { kind: 'fuel', x: 0.65, y: 0.82 },
  { kind: 'fuel', x: 0.68, y: 0.82 },
  { kind: 'fuel', x: 0.71, y: 0.82 },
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
const tankWave: TankGroup = {
  kind: 'tank',
  count: 3,
  band: { far: 0.1, near: 0.4 },
  gap: { min: 1600, max: 2800 },
};

const btrWave: BtrGroup = {
  kind: 'btr',
  count: 3,
  band: { far: 0.1, near: 0.5 },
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
 * 3-2. Тот же док, что 3-1.
 * У горизонта узкая полоса океана: пена и тёмный срез причала.
 * Граната на воде рвётся как на суше.
 */
export const picture: Picture = {
  id: '3-2',
  ground: dockGround(oceanPx, false),
  breakables: [
    ...fieldMarks('boats', boats),
    ...fieldMarks('dockHangars', dockHangars),
    ...fieldMarks('cranes', cranes),
    ...fieldMarks('containers', containers),
    ...fieldMarks('barrels', barrels),
  ],
  fences,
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
