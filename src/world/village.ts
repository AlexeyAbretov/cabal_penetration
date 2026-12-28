import type { FrameLayout } from '../layout';
import type { FenceMark } from '../types';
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

/** Проход привязан к дороге. Каждый ряд занимает место до края окна. */
export function villageFrame(
  visibleWidth: number,
  fences: readonly FenceMark[],
  staged = false,
  top = 0,
): FrameLayout {
  const extra = (visibleWidth - villageView.width) / 2;
  if (extra <= 0) {
    if (top >= 0) {
      return villageView;
    }
    const { sky, field } = villageView;
    // На 4:3 под небо отведено 192 из 432 единиц. В более узком окне
    // сохраняем эту долю, оставляя стену и ступни на месте.
    const height = villageView.height - top;
    const limit = (height * 4) / 9;
    const lift = staged ? 0 : Math.max(0, field.y - top - limit);
    return {
      ...villageView,
      sky: { ...sky, y: top, height: field.y - lift - top },
      field: { ...field, y: field.y - lift, height: field.height + lift },
    };
  }
  const widths = { left: 0, right: 0 };
  for (const mark of fences) {
    if ('edge' in mark) {
      widths[mark.edge] += mark.width / unit;
    }
  }
  const gapLeft = widths.left;
  const gapRight = villageView.width - widths.right;
  const leftScale = widths.left ? 1 + extra / widths.left : 1;
  const rightScale = widths.right ? 1 + extra / widths.right : 1;
  function projectX(x: number): number {
    if (x < gapLeft) {
      return gapLeft + (x - gapLeft) * leftScale;
    }
    if (x > gapRight) {
      return gapRight + (x - gapRight) * rightScale;
    }
    return x;
  }
  return {
    ...villageView,
    sideExtra: extra,
    field: staged
      ? villageView.field
      : { ...villageView.field, yardWidth: visibleWidth },
    track: { ...villageView.track, projectX },
  };
}

/** Доли поля действующего движка для опор, заданных в кадре Г+. */
export function groundMark(x: number, z: number) {
  const foot = project(0, z);
  return {
    x: (x - frame11.left) / span,
    y: (foot.y - frame11.horizon) / (wall - frame11.horizon),
  };
}

/** В бою пехота проходит от домов до бочки, техника за крыльями мешков. */
export function waveLane(lane: number, armor: boolean): number {
  return armor ? 0.3 + (lane - 0.06) / 3 : 0.16 + lane;
}

/** Глубина в исходном поле Г+. Дорожка под стеной не меняет высоту. */
export function groundOffset(y: number, height: number): number {
  const base = villageView.field.height;
  if (height === base) {
    return y;
  }
  return y < height ? (y * base) / height : base + (y - height);
}

/** Масштаб Г+ по опоре в клетках боя, от горизонта до ступней игрока. */
export function groundScale(sole: number, field = villageView.field): number {
  const offset = groundOffset(sole - field.y, field.height);
  return Math.max(0, offset / (feet / unit - villageView.field.y));
}

function laneSole(lane: number): number {
  const field = villageView.field;
  return field.y + lane * field.height;
}

const nearScale = project(0, 816).scale;

/** За ближней линией смягчаем уменьшение целей, сохраняя опоры Г+. */
export function enemyScale(sole: number, field = villageView.field): number {
  const scale = groundScale(sole, field);
  return scale < nearScale ? Math.sqrt(scale * nearScale) : scale;
}

/** Размер на указанной глубине относительно размера на опорной линии. */
export function relativeScale(lane: number, referenceDepth: number): number {
  return enemyScale(laneSole(lane)) / enemyScale(laneSole(referenceDepth));
}

export function personHeight(lane: number): number {
  return (frame11.person * enemyScale(laneSole(lane))) / unit;
}

/** На ближней линии сохраняем скорость и длину перебежки. */
export function strideScale(lane: number): number {
  return groundScale(laneSole(lane)) / nearScale;
}
