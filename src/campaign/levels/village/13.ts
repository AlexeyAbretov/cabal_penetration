import type { DropKind } from '../../../constants';
import type { Picture } from '../../picture';
import type { FenceMark } from '../../../types/fence';
import type { HouseMark } from '../../../types/house';
import type { PropMark } from '../../../types/prop';
import type { InfantryGroup } from '../../../wave';
import { gateGround } from './gates';

/**
 * 1-3. Подступы к воротам авиабазы KEEP OUT.
 * Песчаный газон, асфальт, сетка и вышка на горизонте.
 * Два военных ангара ломаются как дома. Деревянные ящики — как кусты.
 * Перед солдатом квадратная кладка. Волна пока пехота; серые и вертолёт
 * позже.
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

/** Ящики у ограды и на обочине. Бонус — из списка картинки. */
const props: readonly PropMark[] = [
  { kind: 'crate', x: 0.3, y: 0.35 },
  { kind: 'crate', x: 0.35, y: 0.35 },
  { kind: 'crate', x: 0.65, y: 0.35 },
  { kind: 'crate', x: 0.7, y: 0.35 },
];

/** Два ангара и четыре ящика — шесть записей. */
const drops: readonly DropKind[] = [
  'grenades',
  'bonus',
  'grenades',
  'grenades',
  'medal',
  'grenades',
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

/** Картинка 1-3. Пехота до появления серых и вертолёта. */
export const picture: Picture = {
  id: '1-3',
  boss: false,
  ground: gateGround(houses),
  houses,
  props,
  fences,
  shorts: [],
  sandbags: [],
  rails: [],
  barrels: [],
  kilns: [],
  rocks: [],
  stairs: [],
  arches: [],
  statues: [],
  townSigns: [],
  ruins: [],
  trees: [],
  jets: [],
  generators: [],
  forklifts: [],
  pickets: [],
  drops,
  enemyDrops,
  wave: infantryWave,
};
