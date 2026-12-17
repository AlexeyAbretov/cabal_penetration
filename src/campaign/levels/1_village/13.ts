import type { DropKind } from '../../../constants';
import { fieldMarks, type Picture } from '../../picture';
import { houseFacades } from '../../../gfx/fieldFacades';
import type { FenceMark, HouseMark, PropMark } from '../../../types';
import type {
  BtrGroup,
  HelicopterGroup,
  InfantryGroup,
  TankGroup,
} from '../../../wave';
import { gateGround } from './gates';
import { BarrelMark } from '../../../barrels';

/**
 * 1-3. Подступы к воротам авиабазы KEEP OUT.
 * Песчаный газон, асфальт, сетка и вышка на горизонте.
 * Два военных ангара ломаются как дома. Деревянные ящики — как кусты.
 * Перед солдатом квадратная кладка. Пехота, четыре танка, один БТР и два
 * вертолёта. Серый гранатомётчик и санитары ещё нет. Ворота спавн не глушат.
 */
const houses: readonly HouseMark[] = [
  { kind: 'hangarFront', x: 0.12, y: 0.62, w: 200, h: 128 },
  { kind: 'hangarCorner', x: 0.85, y: 0.58, w: 200, h: 128 },
];

/**
 * Забор перед солдатом. Каждая секция — своя середина на дорожке.
 * x — доля ширины: 0 у левого края, 1 у правого.
 * Ширина — лист секции. Квадратные блоки.
 */
const fences: readonly FenceMark[] = [
  { kind: 'square', x: 0.024 },
  { kind: 'square', x: 0.074 },
  { kind: 'square', x: 0.123 },
  { kind: 'square', x: 0.825 },
  { kind: 'square', x: 0.875 },
  { kind: 'square', x: 0.924 },
  { kind: 'square', x: 0.973 },
];

/** Ящики у ограды. Бонус — из списка картинки. */
const props: readonly PropMark[] = [
  { kind: 'crate', x: 0.25, y: 0.35 },
  { kind: 'crate', x: 0.35, y: 0.32 },
  { kind: 'crate', x: 0.65, y: 0.37 },
  { kind: 'crate', x: 0.72, y: 0.35 },
];

const barrels: readonly BarrelMark[] = [
  { kind: 'fuel', x: 0.12, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.15, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.18, y: 0.82, horizon: true },
  { kind: 'waste', x: 0.92, y: 0.82, horizon: true },
  { kind: 'waste', x: 0.96, y: 0.82, horizon: true },
];

/** Два ангара и четыре ящика. Слом роняет одну, лишние не выпадают. */
const drops: readonly DropKind[] = [
  'machinegun',
  'shotgun',
  'grenades',
  'grenades',
  'grenades',
  'grenades',
  'ton',
  'bonus',
  'medal',
  'star',
  'ton',
  'bonus',
  'medal',
  'star',
];

const enemyDrops: readonly DropKind[] = [
  'machinegun',
  'shotgun',
  'grenades',
  'ton',
  'bonus',
  'medal',
  'star',
  'grenades',
];

/**
 * Пехота 1-3. Сорок восемь бойцов, восемь групп по шесть.
 * На сцене не больше шести. Края выпускают бойцов одновременно.
 * Полоса не выше подошвы сетки авиабазы (забор на 0.11 у горизонта).
 */
const infantryWave: readonly InfantryGroup[] = [
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.14, near: 0.24 },
    step: { min: 360, max: 940 },
    gap: { min: 680, max: 1180 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0.14, near: 0.24 },
    step: { min: 400, max: 1020 },
    gap: { min: 680, max: 1180 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.14, near: 0.26 },
    step: { min: 340, max: 900 },
    gap: { min: 1400, max: 2500 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0.14, near: 0.28 },
    step: { min: 380, max: 980 },
    gap: { min: 1600, max: 2700 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.24, near: 0.36 },
    step: { min: 320, max: 860 },
    gap: { min: 1300, max: 2300 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0.24, near: 0.38 },
    step: { min: 360, max: 920 },
    gap: { min: 1500, max: 2600 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.34, near: 0.46 },
    step: { min: 320, max: 840 },
    gap: { min: 1300, max: 2300 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0.34, near: 0.48 },
    step: { min: 340, max: 880 },
    gap: { min: 1400, max: 2400 },
  },
];

/**
 * Четыре гусеничных. Полоса не выше подошвы сетки (забор на 0.11),
 * как у пехоты у ворот.
 */
const tankWave: TankGroup = {
  kind: 'tank',
  count: 4,
  band: { far: 0.14, near: 0.24 },
  gap: { min: 1600, max: 2800 },
};

const btrWave: BtrGroup = {
  kind: 'btr',
  count: 1,
  band: { far: 0.16, near: 0.22 },
  gap: { min: 0, max: 0 },
};

/** Два вертолёта в небе. Ракеты — в точку, где стоит солдат. */
const heliWave: HelicopterGroup = {
  kind: 'helicopter',
  count: 2,
  band: { far: 0.28, near: 0.68 },
  gap: { min: 2200, max: 3800 },
  afterWaves: 2,
};

/** Картинка 1-3. Пехота, танки, БТР и вертолёт. */
export const picture: Picture = {
  id: '1-3',
  ground: gateGround(houses),
  breakables: [
    ...fieldMarks('fieldFacades', houseFacades(houses)),
    ...fieldMarks('props', props),
    ...fieldMarks('barrels', barrels),
  ],
  fences,
  drops,
  enemyDrops,
  wave: [...infantryWave, tankWave, btrWave, heliWave],
};
