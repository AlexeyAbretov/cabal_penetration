import { fieldMarks, type Picture } from '../../picture';
import type {
  BtrGroup,
  DiverGroup,
  HelicopterGroup,
  InfantryGroup,
  TankGroup,
} from '../../../wave';
import { lagoonGround } from './lagoon';
import { PropMark, type RockMark, type StakeMark } from '../../../types';

/**
 * Картинка 2-1. Пляж, небо, пруд и море слева от скалы.
 * Вокруг пруда тонкая трава.
 * Скала на правом горизонте — тот же мыс, что на 2-2 станет ближе.
 * Дома сюда не входят. На ближнем песке слева стоит пальма.
 * Перед солдатом — короткая стена из труб.
 * На сухом песке лежат большие окатанные камни.
 * Волна: восемнадцать пехотинцев, восемь водолазов, четыре танка,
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
 * Восемь водолазов в пруду. На воде не больше двух.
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

/**
 * Пальма на ближнем песке слева, подошва ниже пруда.
 * lean гнёт ствол дугой: right вправо, left влево. Нет поля — прямой.
 * bow — сила дуги. 1 прежний наклон, больше 1 сильнее.
 * Кадр сам становится шире, подошва остаётся на x.
 * Очередь колет крону, потом ствол. Граната валит сразу.
 * Коряги в открытой воде пруда. Рисунок берётся из места метки,
 * поэтому три коряги не повторяют друг друга.
 * y — подошва. Верхняя коряга мельче и ближе к дальнему берегу.
 * Толстое дерево лежит ниже, ближе к камере.
 * Три ветки: слева высокая, справа короткая и ещё одна у ствола.
 * Папоротники на песке. Очередь рвёт перья, затем остаются стержни.
 * Граната валит сразу. Рисунок берётся из места метки.
 * Две дальние у скал: пробежка идёт между стволами, не по правой кроне.
 */
const cliffPalmY = 0.1;
const cliffPalmL = 0.8;
const cliffPalmR = 0.85;

const props: readonly PropMark[] = [
  { kind: 'palm', x: 0.1, y: 0.9, w: 200, h: 176, lean: 'left' },
  { kind: 'palm', x: 0.9, y: 0.5, w: 200, h: 176, lean: 'right' },
  { kind: 'palm', x: 0.1, y: 0.1, w: 200, h: 176, lean: 'right', bow: 4 },
  { kind: 'palm', x: 0.4, y: 0.1, w: 200, h: 176, lean: 'left', bow: 4 },
  { kind: 'palm', x: 0.08, y: 0.1, w: 200, h: 176, lean: 'left' },
  { kind: 'palm', x: 0.6, y: 0.1, w: 200, h: 176, lean: 'right' },
  { kind: 'palm', x: cliffPalmL, y: cliffPalmY, w: 200, h: 176, lean: 'left' },
  { kind: 'palm', x: cliffPalmR, y: cliffPalmY, w: 200, h: 176, lean: 'right' },
  { kind: 'fern', x: 0.4, y: 0.28, w: 100, h: 70 },
  { kind: 'fern', x: 0.9, y: 0.72, w: 100, h: 70 },
  { kind: 'fern', x: 0.16, y: 0.92, w: 100, h: 70 },
  { kind: 'fern', x: 0.7, y: 0.09, w: 100, h: 70 },
  { kind: 'snag', x: 0.42, y: 0.48, w: 80, h: 50 },
  { kind: 'snag', x: 0.3, y: 0.62, w: 100, h: 60 },
  { kind: 'snag', x: 0.56, y: 0.64, w: 92, h: 56 },
  { kind: 'log', x: 0.65, y: 0.62, w: 150, h: 86 },
  { kind: 'stick', x: 0.22, y: 0.5, w: 10, h: 56 },
  { kind: 'stick', x: 0.6, y: 0.43, w: 10, h: 52 },
  { kind: 'stick', x: 0.73, y: 0.48, w: 10, h: 48 },
];

/**
 * Большие окатанные камни на сухом песке.
 * Два ближних стоят перед прудом, дальний — выше воды.
 * Очередь колет, граната разбивает сразу. Остаётся низкая куча.
 * Рисунок берётся из места метки, камни не повторяют друг друга.
 */
const rocks: readonly RockMark[] = [
  { kind: 'beach', x: 0.36, y: 0.88 },
  { kind: 'beach', x: 0.78, y: 0.86 },
  { kind: 'beach', x: 0.3, y: 0.22 },
];

/**
 * Забор из веток на дальнем песке.
 * Секция ломается сама: трава остаётся, ветки становятся третью.
 * Бонус не роняет.
 * Подошва одна. Вправо солдат сворачивает только после верхушек,
 * иначе путь от пруда упирается в ветки.
 */
const farFence = 0.2;
const rightFenceX = 0.52;

const stakes: readonly StakeMark[] = [
  { x: 0.02, y: farFence, span: 0.22 },
  { x: rightFenceX, y: farFence, span: 0.4 },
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
  ground: lagoonGround({
    fenceX: rightFenceX,
    fenceY: farFence,
    palmY: cliffPalmY,
    gapX: (cliffPalmL + cliffPalmR) / 2,
  }),
  breakables: [
    ...fieldMarks('props', props),
    ...fieldMarks('stakes', stakes),
    ...fieldMarks('rocks', rocks),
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
  wave: [...infantryWave, diverWave, tankWave, btrWave, heliPair, heliFlight],
};
