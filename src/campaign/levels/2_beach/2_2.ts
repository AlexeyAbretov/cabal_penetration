import { fieldMarks, type Picture } from '../../picture';
import type { PropMark } from '../../../types';
import { coveGround } from './cove';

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
  wave: [],
};
