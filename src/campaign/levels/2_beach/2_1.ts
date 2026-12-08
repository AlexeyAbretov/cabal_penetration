import type { Picture } from '../../picture';
import { lagoonGround } from './lagoon';

/**
 * Картинка 2-1. Пляж, небо, пруд и море слева от скалы.
 * Скала на правом горизонте — тот же мыс, что на 2-2 станет ближе.
 * Дома и деревья сюда не входят. Перед солдатом — короткая стена из труб.
 */
export const picture: Picture = {
  id: '2-1',
  ground: lagoonGround(),
  breakables: [],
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
  drops: [],
  enemyDrops: [],
  wave: [],
};
