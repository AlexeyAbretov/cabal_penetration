import { fieldMarks, type Picture } from '../../picture';
import type { PropMark } from '../../../types';
import { coveGround } from './cove';
import { InfantryGroup } from '../../../wave';

/**
 * Картинка 2-2. Море слева, мыс ближе, мелкая скала над водой.
 * Песок ниже слева и выше справа.
 * Дома и деревья сюда не входят.
 * Перед солдатом насыпь: три секции слева, три справа, середина пустая.
 * На песке три лодки. Дальняя мельче, ближняя крупнее.
 * Носы не вдоль кадра: плюс опускает нос к солдату.
 */

/**
 * У кромки, на дальнем песке справа и ближе к солдату.
 * Подошва на сухом песке: море слева до неё не доходит.
 * У воды нос влево и вниз, дальняя чуть вверх, ближняя вниз вправо.
 */
const boats: readonly PropMark[] = [
  { kind: 'boat', x: 0.2, y: 0.5, face: 'left', turn: 10 },
  { kind: 'boat', x: 0.7, y: 0.3, face: 'right', turn: -16 },
  { kind: 'boat', x: 0.54, y: 0.74, face: 'right' },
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

export const picture: Picture = {
  id: '2-2',
  ground: coveGround(),
  breakables: [...fieldMarks('props', boats)],
  fences: [
    { kind: 'berm', x: 0.068 },
    { kind: 'berm', x: 0.203 },
    { kind: 'berm', x: 0.338 },
    { kind: 'berm', x: 0.662 },
    { kind: 'berm', x: 0.797 },
    { kind: 'berm', x: 0.932 },
  ],
  drops: [],
  enemyDrops: [],
  wave: [...infantryWave],
};
