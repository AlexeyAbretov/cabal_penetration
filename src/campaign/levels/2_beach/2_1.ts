import { fieldMarks, type Picture } from '../../picture';
import type {
  BtrGroup,
  DiverGroup,
  HelicopterGroup,
  InfantryGroup,
  TankGroup,
} from '../../../wave';
import { lagoonGround } from './lagoon';
import { PropMark } from '../../../types';

/**
 * Картинка 2-1. Пляж, небо, пруд и море слева от скалы.
 * Вокруг пруда тонкая трава.
 * Скала на правом горизонте — тот же мыс, что на 2-2 станет ближе.
 * Дома и деревья сюда не входят. Перед солдатом — короткая стена из труб.
 * Волна: восемнадцать пехотинцев, четыре водолаза, четыре танка,
 * два БТР, пять вертолётов.
 */

/**
 * Песок выше пруда. Море у горизонта кончается около 0.11 глубины,
 * вода пруда начинается около 0.29. Ступни остаются на сухом песке.
 */
const abovePond = { far: 0.14, near: 0.25 };

/**
 * Открытая вода пруда. Море у горизонта мельче 0.11,
 * песок выше пруда кончается около 0.29.
 */
const inPond = { far: 0.4, near: 0.62 };

/**
 * Небо над морем. 0 у верха кадра, 1 у горизонта.
 * Винт рисуется выше полозьев, малый far уходит за край.
 */
const overSea = { far: 0.55, near: 0.82 };

/**
 * Пехота 2-1. Восемнадцать бойцов: по шесть с краёв, затем по три.
 * На сцене не больше шести. Оба края выпускают сразу.
 * Полоса — песок выше пруда.
 */
const infantryWave: readonly InfantryGroup[] = [
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: abovePond,
    step: { min: 380, max: 980 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: abovePond,
    step: { min: 420, max: 1100 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 3,
    from: 'left',
    band: abovePond,
    step: { min: 360, max: 920 },
    gap: { min: 2400, max: 4000 },
  },
  {
    kind: 'infantry',
    count: 3,
    from: 'right',
    band: abovePond,
    step: { min: 400, max: 1000 },
    gap: { min: 2600, max: 4200 },
  },
];

/**
 * Четыре водолаза в пруду. На воде не больше двух.
 * Та же пуля, что у пехоты. Ищут открытую воду сами.
 */
const diverWave: DiverGroup = {
  kind: 'diver',
  count: 8,
  band: inPond,
  step: { min: 900, max: 1600 },
  gap: { min: 1400, max: 2400 },
};

/** Четыре гусеничных на том же песке, вместе со второй волной пехоты. */
const tankWave: TankGroup = {
  kind: 'tank',
  count: 4,
  band: abovePond,
  gap: { min: 1600, max: 2800 },
  afterWaves: 1,
};

/** Два БТР на том же песке, ближе к последним группам пехоты. */
const btrWave: BtrGroup = {
  kind: 'btr',
  count: 2,
  band: abovePond,
  gap: { min: 1400, max: 2200 },
  afterWaves: 1,
};

const props: readonly PropMark[] = [
  { kind: 'bush', x: 0.4, y: 0.2, w: 100, h: 70 },
  { kind: 'bush', x: 0.9, y: 0.62, w: 100, h: 70 },
];

/**
 * Двое по одному. На сцене один, пока это не звено.
 */
const heliPair: HelicopterGroup = {
  kind: 'helicopter',
  count: 2,
  band: overSea,
  gap: { min: 2200, max: 3800 },
  afterWaves: 2,
};

/**
 * Трое звеном, когда одиночки уже вышли и небо пустое.
 * gap не даёт встать в одну точку.
 */
const heliFlight: HelicopterGroup = {
  kind: 'helicopter',
  count: 3,
  band: overSea,
  gap: { min: 1700, max: 2100 },
  afterWaves: 2,
  flight: 3,
};

export const picture: Picture = {
  id: '2-1',
  ground: lagoonGround(),
  breakables: [...fieldMarks('props', props)],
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
  wave: [...infantryWave, diverWave, tankWave, btrWave, heliPair, heliFlight],
};
