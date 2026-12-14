import { fieldMarks, type Picture } from '../../picture';
import type { PropMark, RockMark } from '../../../types';
import { coveGround } from './cove';
import { type BoatGroup, HelicopterGroup, InfantryGroup } from '../../../wave';

/**
 * Картинка 2-2. Море слева, мыс ближе, мелкая скала над водой.
 * Песок ниже слева и выше справа.
 * Дома сюда не входят. На песке пальмы и папоротник.
 * Перед солдатом насыпь: три секции слева, три справа, середина пустая.
 * На песке три лодки. Дальняя мельче, ближняя крупнее.
 * Носы не вдоль кадра: плюс опускает нос к солдату.
 * Волна: восемнадцать пехотинцев справа, шесть катеров,
 * шесть вертолётов.
 */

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

/**
 * Катера с пулемётом. Слева из моря до кромки пляжа,
 * дальше стоят и только тогда бьют очередью как БТР.
 * На сцене не больше двух. Третий выходит, когда один потоплен.
 */
const boatWave: BoatGroup = {
  kind: 'boat',
  count: 6,
  gap: { min: 1800, max: 3200 },
  afterWaves: 1,
};

const heliPair: HelicopterGroup = {
  kind: 'helicopter',
  count: 6,
  band: { far: 0.55, near: 0.82 },
  gap: { min: 2200, max: 3800 },
  afterWaves: 2,
};

/**
 * Большие окатанные камни на сухом песке.
 * Очередь колет, граната разбивает сразу. Остаётся низкая куча.
 * Рисунок берётся из места метки, камни не повторяют друг друга.
 */
const rocks: readonly RockMark[] = [
  { kind: 'beach', x: 0.36, y: 0.88 },
  { kind: 'beach', x: 0.78, y: 0.86 },
  { kind: 'beach', x: 0.3, y: 0.22 },
];

const props: readonly PropMark[] = [
  { kind: 'palm', x: 0.1, y: 0.9, w: 200, h: 176, lean: 'left' },
  { kind: 'palm', x: 0.9, y: 0.5, w: 200, h: 176, lean: 'right' },
  { kind: 'palm', x: 0.4, y: 0.1, w: 200, h: 176, lean: 'right' },
  { kind: 'palm', x: 0.38, y: 0.1, w: 200, h: 176, lean: 'left', bow: 4 },
  { kind: 'palm', x: 0.6, y: 0.1, w: 200, h: 176, lean: 'right' },
  { kind: 'palm', x: 0.6, y: 0.1, w: 200, h: 176, lean: 'left' },
  { kind: 'palm', x: 0.8, y: 0.1, w: 200, h: 176, lean: 'left' },
  { kind: 'fern', x: 0.4, y: 0.28, w: 100, h: 70 },
  { kind: 'fern', x: 0.9, y: 0.72, w: 100, h: 70 },
  { kind: 'fern', x: 0.16, y: 0.92, w: 100, h: 70 },
  { kind: 'fern', x: 0.7, y: 0.09, w: 100, h: 70 },
  { kind: 'stick', x: 0.73, y: 0.48, w: 10, h: 48 },
  { kind: 'boat', x: 0.2, y: 0.5, face: 'left', turn: 10 },
  { kind: 'boat', x: 0.7, y: 0.3, face: 'right', turn: -16 },
  { kind: 'boat', x: 0.54, y: 0.74, face: 'right' },
];

export const picture: Picture = {
  id: '2-2',
  ground: coveGround(),
  breakables: [...fieldMarks('props', props), ...fieldMarks('rocks', rocks)],
  fences: [
    { kind: 'berm', x: 0.068 },
    { kind: 'berm', x: 0.203 },
    { kind: 'berm', x: 0.338 },
    { kind: 'berm', x: 0.662 },
    { kind: 'berm', x: 0.797 },
    { kind: 'berm', x: 0.932 },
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
  wave: [...infantryWave, boatWave, heliPair],
};
