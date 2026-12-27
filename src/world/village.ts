import type { FrameLayout } from '../layout';
import { frame11, project } from './camera';

const wall = project(0, 510).y;
const feet = project(0, 460).y;
const span = frame11.right - frame11.left;

/**
 * Единый переход для старых правил боя. Одна клетка симуляции равна
 * 9/8 единицы макета по обеим осям. Скорости, радиусы, хитбоксы и путь
 * переката проходят ту же матрицу, время и доля пройденного пути прежние.
 */
export const unit = 9 / 8;
export const playerScale = frame11.person / unit / 43;
export const wallHeight = 40 / unit;
export const localX = (x: number): number => (x - frame11.left) / unit;

export const villageView: FrameLayout = {
  width: span / unit,
  height: frame11.height / unit,
  sky: { x: 0, y: 0, width: span / unit, height: frame11.horizon / unit },
  field: {
    x: 0,
    y: frame11.horizon / unit,
    width: span / unit,
    height: (wall - frame11.horizon) / unit,
    projected: true,
  },
  track: {
    x: 0,
    y: wall / unit,
    width: span / unit,
    worldWidth: span / unit,
    height: (feet - wall) / unit,
    projected: true,
  },
  hud: {
    projected: true,
    x: 0,
    y: feet / unit,
    width: span / unit,
    height: frame11.hud / unit,
  },
};

export const sections = [
  { id: 'stone-1', left: 32, width: 60 },
  { id: 'stone-2', left: 92, width: 60 },
  { id: 'stone-3', left: 152, width: 60 },
  { id: 'rust-1', left: 288, width: 80 },
  { id: 'rust-2', left: 368, width: 80 },
  { id: 'rust-3', left: 448, width: 80 },
  { id: 'rust-4', left: 528, width: 80 },
].map(({ id, left, width }) => ({
  id,
  x: localX(left + width / 2),
  width: width / unit,
  bottom: wall / unit,
  height: wallHeight,
}));

/** Доли поля действующего движка для опор, заданных в кадре Г+. */
export function groundMark(x: number, z: number) {
  const foot = project(0, z);
  return {
    x: (x - frame11.left) / span,
    y: (foot.y - frame11.horizon) / (wall - frame11.horizon),
  };
}

/** Перенос полос волны в диапазон трёх контрольных линий. */
export function waveLane(lane: number, armor: boolean): number {
  const far = armor ? 2450 : 1530;
  const near = armor ? 1530 : 816;
  const fraction = armor ? (lane - 0.06) / 0.24 : lane / 0.46;
  return groundMark(frame11.center, far + (near - far) * fraction).y;
}

/** Масштаб Г+ по опоре в клетках боя, от горизонта до ступней игрока. */
export function groundScale(sole: number): number {
  const horizon = villageView.field.y;
  return Math.max(0, (sole - horizon) / (feet / unit - horizon));
}

function laneSole(lane: number): number {
  const field = villageView.field;
  return field.y + lane * field.height;
}

const nearScale = project(0, 816).scale;

/** За ближней линией смягчаем уменьшение целей, сохраняя опоры Г+. */
export function enemyScale(sole: number): number {
  const scale = groundScale(sole);
  return scale < nearScale ? Math.sqrt(scale * nearScale) : scale;
}

export function personHeight(lane: number): number {
  return (frame11.person * enemyScale(laneSole(lane))) / unit;
}

/** На ближней линии сохраняем скорость и длину перебежки. */
export function strideScale(lane: number): number {
  return groundScale(laneSole(lane)) / nearScale;
}
