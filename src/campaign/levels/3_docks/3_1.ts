import { BarrelMark } from '../../../barrels';
import {
  BomberGroup,
  BtrGroup,
  HelicopterGroup,
  TankGroup,
} from '../../../wave';
import { fieldMarks, type Picture } from '../../picture';
import { dockGround } from './dock';

const barrels: readonly BarrelMark[] = [
  { kind: 'waste', x: 0.12, y: 0.82 },
  { kind: 'waste', x: 0.15, y: 0.82 },
  { kind: 'fuel', x: 0.62, y: 0.82 },
  { kind: 'fuel', x: 0.65, y: 0.82 },
];

const tankWave: TankGroup = {
  kind: 'tank',
  count: 3,
  band: { far: 0.1, near: 0.32 },
  gap: { min: 1600, max: 2800 },
};

const btrWave: BtrGroup = {
  kind: 'btr',
  count: 3,
  band: { far: 0.12, near: 0.3 },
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
 * 3-1. Док. Только земля.
 * Бетон от начала сцены до горизонта, как площадка 1-4.
 * Выше горизонта только голубое небо.
 */
export const picture: Picture = {
  id: '3-1',
  ground: dockGround(),
  breakables: [...fieldMarks('barrels', barrels)],
  fences: [
    { kind: 'concrete', x: 0.1 },
    { kind: 'concrete', x: 0.15 },
    { kind: 'concrete', x: 0.2 },
    { kind: 'concrete', x: 0.25 },
    { kind: 'concrete', x: 0.3 },
    { kind: 'concrete', x: 0.66 },
    { kind: 'concrete', x: 0.71 },
    { kind: 'concrete', x: 0.76 },
    { kind: 'concrete', x: 0.81 },
    { kind: 'concrete', x: 0.86 },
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
  wave: [tankWave, btrWave, heliWave, bomberWave],
};
