import type { Picture } from '../../picture';
import { coveGround } from './cove';

/**
 * Картинка 2-2. Море слева, мыс ближе, мелкая скала над водой.
 * Песок ниже слева и выше справа.
 * Дома и деревья сюда не входят.
 * Перед солдатом насыпь: три секции слева, три справа, середина пустая.
 */
export const picture: Picture = {
  id: '2-2',
  ground: coveGround(),
  breakables: [],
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
