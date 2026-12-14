import { houseFacades } from '../../../gfx/fieldFacades';
import type {
  FenceMark,
  HouseMark,
  PropMark,
  RockMark,
  TreeMark,
} from '../../../types';
import {
  BtrGroup,
  HelicopterGroup,
  InfantryGroup,
  TankGroup,
} from '../../../wave';
import { fieldMarks, type Picture } from '../../picture';
import { gladeGround } from './glade';

const trees: readonly TreeMark[] = [
  { x: 0.05, y: 0.06, h: 80, live: true, firm: true },
  { x: 0.1, y: 0.03, h: 100, live: true, firm: true },
  { x: 0.15, y: 0.04, h: 80, live: true, firm: true },
  { x: 0.2, y: 0.045, h: 90, live: true, firm: true },
  { x: 0.25, y: 0.06, h: 80, live: true, firm: true },
];

const houses: readonly HouseMark[] = [
  {
    kind: 'bungalow',
    facing: 'right',
    look: 1,
    x: 0.15,
    y: 0.65,
    w: 260,
    h: 140,
  },
  {
    kind: 'bungalow',
    facing: 'left',
    look: 3,
    x: 0.4,
    y: 0.3,
    w: 240,
    h: 120,
  },
  {
    kind: 'bungalow',
    facing: 'front',
    look: 1,
    x: 0.9,
    y: 0.65,
    w: 260,
    h: 140,
  },
];

const fences: readonly FenceMark[] = [
  { kind: 'square', x: 0.024 },
  { kind: 'square', x: 0.074 },
  { kind: 'square', x: 0.123 },
  { kind: 'square', x: 0.173 },
  { kind: 'square', x: 0.825 },
  { kind: 'square', x: 0.875 },
  { kind: 'square', x: 0.924 },
  { kind: 'square', x: 0.973 },
];

const props: readonly PropMark[] = [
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
  { kind: 'bush', x: 0.1, y: 0.8, w: 100, h: 80 },
  { kind: 'bush', x: 0.9, y: 0.8, w: 100, h: 80 },
];

const rocks: readonly RockMark[] = [
  { kind: 'facet', x: 0.3, y: 0.05, firm: true },
  { kind: 'beach', x: 0.5, y: 0.45, w: 60, h: 40 },
  { kind: 'beach', x: 0.35, y: 0.6, w: 80, h: 60 },
  { kind: 'beach', x: 0.7, y: 0.75 },
];

const infantryWave: readonly InfantryGroup[] = [
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0, near: 0.14 },
    step: { min: 380, max: 980 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0, near: 0.3 },
    step: { min: 420, max: 1100 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 3,
    from: 'right',
    band: { far: 0, near: 0.7 },
    step: { min: 360, max: 920 },
    gap: { min: 2400, max: 4000 },
  },
  {
    kind: 'infantry',
    count: 3,
    from: 'right',
    band: { far: 0, near: 1 },
    step: { min: 400, max: 1000 },
    gap: { min: 2600, max: 4200 },
  },
];

const heliPair: HelicopterGroup = {
  kind: 'helicopter',
  count: 6,
  band: { far: 0.35, near: 0.82 },
  gap: { min: 2200, max: 3800 },
  afterWaves: 2,
};

const tankWave: TankGroup = {
  kind: 'tank',
  count: 4,
  band: { far: 0.14, near: 0.25 },
  gap: { min: 1600, max: 2800 },
  afterWaves: 2,
};

/** Два БТР на поле, ближе к последним группам пехоты. */
const btrWave: BtrGroup = {
  kind: 'btr',
  count: 2,
  band: { far: 0.14, near: 0.25 },
  gap: { min: 1400, max: 2200 },
  afterWaves: 1,
};

/**
 * Картинка 2-3. Земля: песок, газон и извилистая дорога.
 * Слева от дороги на горизонте вилла с открытой террасой.
 * Лист в земле, не ломается. Три бунгало ломаются как дома.
 * Под виллой узкая кромка воды до правого края.
 * Скалы как на 2-2: шапка зелёная, нижние две трети в зелени.
 * Волна: восемнадцать пехотинцев, шесть вертолётов,
 * четыре танка и два БТР.
 */
export const picture: Picture = {
  id: '2-3',
  ground: gladeGround(),
  breakables: [
    ...fieldMarks('fieldFacades', houseFacades(houses)),
    ...fieldMarks('props', props),
    ...fieldMarks('rocks', rocks),
    ...fieldMarks('trees', trees),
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
  wave: [...infantryWave, heliPair, tankWave, btrWave],
};
