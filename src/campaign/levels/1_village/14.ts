import type { DropKind } from '../../../constants';
import { fieldMarks, type Picture } from '../../picture';
import type { BarrelMark } from '../../../barrels';
import type { FenceMark, JetMark, PropMark } from '../../../types';
import type {
  BomberGroup,
  BtrGroup,
  HelicopterGroup,
  InfantryGroup,
  TankGroup,
} from '../../../wave';
import { apronGround } from './apron';
import type { SheetMetalMark } from '../../../gfx/sheetMetal';

/**
 * 1-4. Аэродром. Небо, горы, газон у горизонта, бетон площадки.
 * Здания заднего плана врисованы в землю: ангар с зелёной крышей,
 * казарма, дальний корпус, вышка, ряд сараев и кусты между ними.
 * Перед солдатом деревянные ящики своей ширины.
 * У каждого своя середина на дорожке. Дыра между рядами пустая.
 * В глубине бетона две жёлтые стопки. Лист своими пикселями.
 * На бетоне пара топливных бочек своим листом, между рядами лёгких.
 * Пара еврокубов своим листом стоит в середине бетона.
 * На бетоне лёгкие самолёты по краям и один транспортный.
 * Справа на бетоне передвижной генератор своим листом.
 * Погрузчик на бетоне слева. Глубина его не уменьшает.
 * Транспорт — верхний центр бетона, нос влево, лист своими пикселями.
 * Волна — пятьдесят пехотинцев, четыре танка, один БТР, два вертолёта
 * и десять заходов бомбардировщика. Заход полоску ENEMY не ест.
 * Босс уровня выходит на эту площадку, когда полоска пустеет.
 */

/**
 * Лёгкие по краям. Транспорт — верхний центр бетона, сразу под газоном.
 * Нос на листе слева. Подошва — доля опорного поля вниз от горизонта.
 */
/** Генератор справа, погрузчик левее. Подошва — доля поля от горизонта. */
const sheetMetal: readonly SheetMetalMark[] = [
  { kind: 'generator', x: 0.92, y: 0.42 },
  { kind: 'forklift', x: 0.3, y: 0.46 },
  { kind: 'cart', x: 0.62, y: 0.44 },
];

const jets: readonly JetMark[] = [
  { face: 'left', x: 0.1, y: 0.7 },
  { face: 'left', x: 0.1, y: 0.9 },
  { face: 'right', x: 0.78, y: 0.7 },
  { face: 'right', x: 0.78, y: 0.9 },
  { kind: 'transport', face: 'left', x: 0.5, y: 0.2 },
];

/**
 * Ящики на дорожке. x — доля ширины, середина ящика.
 * Соседние в ряду стоят встык и чередуют кучи.
 */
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
 * Две стопки на бетоне: левее транспорта и правее, дальше.
 * Подошва — доля опорного поля вниз от горизонта.
 */
const props: readonly PropMark[] = [
  { kind: 'supply', x: 0.38, y: 0.34, w: 54, h: 42 },
  { kind: 'supply', x: 0.6, y: 0.15, w: 30, h: 24 },
];

/**
 * Топливные бочки по краям и пара еврокубов в середине бетона.
 * Лист своими пикселями. Кучи над ящиками, между рядами лёгких:
 * самолёты по краям их не накрывают.
 * Еврокубы стоят встык, впереди транспорта и жёлтых стопок.
 * Подошва — доля опорного поля вниз от горизонта.
 */
const barrels: readonly BarrelMark[] = [
  { kind: 'fuel', x: 0.12, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.15, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.17, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.92, y: 0.82, horizon: true },
  { kind: 'fuel', x: 0.96, y: 0.82, horizon: true },
  { kind: 'ibc', x: 0.5, y: 0.58, horizon: true, dx: -19 },
  { kind: 'ibc', x: 0.5, y: 0.58, horizon: true, dx: 19 },
];

const enemyDrops: readonly DropKind[] = [
  'machinegun',
  'shotgun',
  'grenades',
  'grenades',
  'ton',
  'ton',
  'ton',
  'ton',
  'bonus',
  'medal',
  'star',
  'grenades',
  'grenades',
];

const drops: readonly DropKind[] = [
  'grenades',
  'machinegun',
  'bonus',
  'shotgun',
  'star',
  'grenades',
  'bonus',
  'ton',
  'ton',
  'medal',
  'ton',
  'grenades',
  'bonus',
  'grenades',
];

/**
 * Пехота 1-4. Пятьдесят бойцов: восемь групп по шесть и хвост из двух.
 * На сцене не больше шести. Края выпускают бойцов одновременно.
 */
const infantryWave: readonly InfantryGroup[] = [
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.12, near: 0.22 },
    step: { min: 360, max: 940 },
    gap: { min: 680, max: 1180 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0.12, near: 0.22 },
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
  {
    kind: 'infantry',
    count: 2,
    from: 'left',
    band: { far: 0.4, near: 0.5 },
    step: { min: 320, max: 820 },
    gap: { min: 1200, max: 2100 },
  },
];

/** Четыре гусеничных по бетону площадки. */
const tankWave: TankGroup = {
  kind: 'tank',
  count: 4,
  band: { far: 0.1, near: 0.32 },
  gap: { min: 1600, max: 2800 },
};

const btrWave: BtrGroup = {
  kind: 'btr',
  count: 1,
  band: { far: 0.12, near: 0.3 },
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

/** Десять заходов бомбардировщика. Число заходов — count. */
const bomberWave: BomberGroup = {
  kind: 'bomber',
  count: 10,
  gap: { min: 5200, max: 8400 },
};

/** Картинка 1-4. Площадка, пехота, танки, БТР и бомбардировщик. */
export const picture: Picture = {
  id: '1-4',
  ground: apronGround(),
  breakables: [
    ...fieldMarks('props', props),
    ...fieldMarks('barrels', barrels),
    ...fieldMarks('jets', jets),
    ...fieldMarks('sheetMetal', sheetMetal),
  ],
  fences,
  /**
   * Четырнадцать записей на семнадцать объектов: две стопки,
   * пять бочек, пара еврокубов, пять самолётов, три листа техники.
   * Три слома ничего не роняют.
   */
  drops,
  enemyDrops,
  wave: [...infantryWave, tankWave, btrWave, heliWave, bomberWave],
};
