import { project } from './camera';
import { groundMark, personHeight, villageView } from './village';

// Опоры из docs/frame, 0.2. Справа все три маршрута пересекают фасад
// на Z = 1428. Дальний проходит за домом, остальные перед ним.
const patrols = [
  { x: -155, z: 1530 },
  { x: -50, z: 1122 },
  { x: -162, z: 816 },
].map(({ x, z }) => ({
  ...groundMark(project(x, z).x, z),
  turn: groundMark(580, z).x,
}));
const far = patrols[0];
const field = villageView.field;

export const motion11 = {
  patrols,
  tank: groundMark(310, 2142),
  aim: {
    x: field.x + field.width * far.x,
    y: field.y + field.height * far.y - personHeight(far.y) / 2,
  },
  gap: { 'rust-3': 0 },
  backdrop: 'live-field-plus',
};
