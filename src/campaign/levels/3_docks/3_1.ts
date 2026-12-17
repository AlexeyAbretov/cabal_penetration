import { BarrelMark } from '../../../barrels';
import { BoatMark } from '../../../boats';
import type { ContainerMark } from '../../../containers';
import type { CraneMark } from '../../../cranes';
import type { DockHangarMark } from '../../../dockHangars';
import {
  BomberGroup,
  BtrGroup,
  HelicopterGroup,
  InfantryGroup,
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

/** Узкий торец дальше, длинная стенка ближе. По четыре варианта. */
const containers: readonly ContainerMark[] = [
  { turn: 'end', variant: 0, x: 0.7, y: 0.6 },
  { turn: 'end', variant: 3, x: 0.8, y: 0.6 },
  { turn: 'end', variant: 3, x: 0.1, y: 0.1, firm: true, h: 60, w: 60 },
  {
    turn: 'end',
    variant: 3,
    x: 0.1,
    y: -0.05,
    firm: true,
    h: 60,
    w: 60,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 0,
    x: 0.13,
    y: 0.1,
    firm: true,
    h: 60,
    w: 60,
  },
  {
    turn: 'end',
    variant: 2,
    x: 0.13,
    y: -0.05,
    firm: true,
    h: 60,
    w: 60,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 3,
    x: 0.7,
    y: 0,
    firm: true,
    h: 20,
    w: 20,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 0,
    x: 0.7,
    y: -0.05,
    firm: true,
    h: 20,
    w: 20,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 3,
    x: 0.71,
    y: 0,
    firm: true,
    h: 20,
    w: 20,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 0,
    x: 0.71,
    y: -0.05,
    firm: true,
    h: 20,
    w: 20,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 3,
    x: 0.72,
    y: 0,
    firm: true,
    h: 20,
    w: 20,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 3,
    x: 0.73,
    y: 0,
    firm: true,
    h: 20,
    w: 20,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 2,
    x: 0.73,
    y: -0.05,
    firm: true,
    h: 20,
    w: 20,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 3,
    x: 0.74,
    y: 0,
    firm: true,
    h: 20,
    w: 20,
    smooth: false,
  },
  {
    turn: 'end',
    variant: 3,
    x: 0.75,
    y: 0,
    firm: true,
    h: 20,
    w: 20,
    smooth: false,
  },
];

/**
 * Два вида. h — пиксели у дорожки, глубина уменьшает.
 * yaw 180 зеркалит лист: стрела смотрит влево.
 * hp — попадания очереди. Нет hp — двенадцать.
 */
const cranes: readonly CraneMark[] = [
  { kind: 'front', x: 0.05, y: 0.05, h: 150 },
  { kind: 'front', x: 0.78, y: 0, h: 60, yaw: 180 },
  { kind: 'front', x: 0.82, y: 0, h: 60, yaw: 180 },
  { kind: 'front', x: 0.85, y: 0, h: 60, yaw: 180 },
  { kind: 'front', x: 0.58, y: 0, h: 50, yaw: 180 },
  { kind: 'front', x: 0.62, y: 0, h: 50, yaw: 180 },
  { kind: 'front', x: 0.65, y: 0, h: 40, yaw: 180 },
  { kind: 'front', x: 0.28, y: 0, h: 40 },
  { kind: 'front', x: 0.32, y: 0, h: 40 },
  { kind: 'front', x: 0.35, y: 0, h: 60 },
];

/**
 * Один лист, бок справа. h — пиксели у дорожки, глубина уменьшает.
 * yaw 180 зеркалит: бок слева. firm не ломается.
 * smooth: false оставляет прямой срез. Нет hp — шестнадцать.
 */
const dockHangars: readonly DockHangarMark[] = [
  { x: 0.15, y: 0.6, h: 130 },
  { x: 0.4, y: 0.28, h: 78 },
  { x: 0.2, y: 0, h: 25, firm: true, smooth: false },
  { x: 0.4, y: 0, h: 25, firm: true, smooth: false },
  { x: 0.43, y: 0, h: 25, firm: true, smooth: false },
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

const infantryWave: readonly InfantryGroup[] = [
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0, near: 0.3 },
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
    from: 'left',
    band: { far: 0, near: 0.3 },
    step: { min: 360, max: 920 },
    gap: { min: 2400, max: 4000 },
  },
  {
    kind: 'infantry',
    count: 3,
    from: 'right',
    band: { far: 0, near: 0.3 },
    step: { min: 400, max: 1000 },
    gap: { min: 2600, max: 4200 },
  },
];

const boats: readonly BoatMark[] = [
  { kind: 'ship', x: 0.47, y: 0, horizon: true, firm: true, h: 20 },
  {
    kind: 'ship',
    x: 0.52,
    y: 0,
    horizon: true,
    yaw: 180,
    firm: true,
    h: 20,
  },
];

/**
 * 3-1. Док.
 * Бетон от начала сцены до горизонта, как площадка 1-4.
 * Выше горизонта только голубое небо.
 * Контейнеры: узкий торец и длинная стенка, по четыре варианта.
 * Краны: фронт и разворот вправо, зеркало на 180, свой размер и hp.
 * Очередь колет кран: трещина, вмятина и искры.
 * Слом крана без огня: верх кусками, нижняя доля остаётся.
 * Ангар: трещины по жизни, как на 1-3, искры в ударе.
 * Слом уходит вниз, остаётся низ и огонь.
 */
export const picture: Picture = {
  id: '3-1',
  ground: dockGround(),
  breakables: [
    ...fieldMarks('barrels', barrels),
    ...fieldMarks('containers', containers),
    ...fieldMarks('cranes', cranes),
    ...fieldMarks('dockHangars', dockHangars),
    ...fieldMarks('boats', boats),
  ],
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
  wave: [tankWave, btrWave, heliWave, bomberWave, ...infantryWave],
};
