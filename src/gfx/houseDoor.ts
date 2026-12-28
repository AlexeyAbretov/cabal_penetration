import type { BuildingKind, HouseMark } from '../types';
import { relativeScale } from '../world/village';
import {
  belowHorizon,
  fieldScale,
  fitScale,
  yardX,
  type Rect,
} from '../layout';

/**
 * Размер фасада на этом поле: глубина мельчит дальний дом, узкое окно сжимает
 * все.
 */
export function buildingBox(
  mark: {
    w: number;
    h: number;
    y: number;
    kind?: BuildingKind;
    referenceDepth?: number;
  },
  field: Rect,
): { w: number; h: number } {
  const { w: baseW, h: baseH, y: feet, kind, referenceDepth } = mark;
  if (kind === 'hangarCorner' || kind === 'hangarFront') {
    return { w: baseW, h: baseH };
  }
  if (kind === 'villa') {
    const fit = fitScale(field);
    return {
      w: Math.max(2, Math.round(baseW * fit)),
      h: Math.max(2, Math.round(baseH * fit)),
    };
  }
  const y = field.y + belowHorizon(feet, field);
  const scale = referenceDepth
    ? relativeScale(feet, referenceDepth)
    : fieldScale(y, field) * fitScale(field);
  return {
    w: Math.max(20, Math.round(baseW * scale)),
    h: Math.max(20, Math.round(baseH * scale)),
  };
}

export type DoorPlan = {
  x: number;
  y: number;
  w: number;
  h: number;
  foot: number;
};

/** Верх кирпичного цоколя. Порог двери садится сюда, не над ним. */
export function foundation(kind: BuildingKind, h: number): number {
  if (kind === 'manor') {
    return Math.round(h * 0.84);
  }
  if (kind === 'hangar' || kind === 'hangarFront' || kind === 'hangarCorner') {
    return Math.round(h * 0.9);
  }
  if (kind === 'hut') {
    return Math.round(h * 0.82);
  }
  if (kind === 'shed') {
    return Math.round(h * 0.8);
  }
  return Math.round(h * 0.78);
}

/**
 * Дверь выше, чем шире, и стоит на крыльце.
 * Низкий фасад мельчит ширину вместе с высотой: щель под окном не плющит её в
 * полоску.
 */
export function planDoor(
  kind: BuildingKind,
  w: number,
  h: number,
): DoorPlan | null {
  const spec = doorSpec(kind, w, h);
  if (!spec) {
    return null;
  }
  const foot = h - 2;
  const porchTop = Math.min(spec.found, foot - 4);
  const avail = porchTop - spec.top;
  if (avail < 4 || spec.wallW < 6) {
    return null;
  }
  const ratio = 1.8;
  let doorW = Math.max(4, Math.min(spec.wantW, spec.wallW - 2));
  let doorH = Math.min(avail, Math.round(doorW * ratio));
  if (doorH < doorW * 1.45) {
    doorW = Math.max(4, Math.floor(avail / ratio));
    doorH = Math.min(avail, Math.round(doorW * ratio));
  }
  if (doorH <= doorW) {
    doorW = Math.max(3, Math.floor(doorH / 1.6));
  }
  const maxX = spec.wallX + spec.wallW - doorW;
  const x = Math.max(
    spec.wallX,
    Math.min(maxX, spec.wallX + Math.round(spec.wallW * spec.along)),
  );
  return { x, y: porchTop - doorH, w: doorW, h: doorH, foot };
}

/**
 * Вытоптанная земля перед дверью, в пикселях поля.
 * Середина пятна — середина двери, не середина фасада.
 */
export function doorPath(
  mark: HouseMark,
  field: Rect,
): { cx: number; cy: number; rx: number; ry: number } | null {
  const { kind, x, y } = mark;
  if (
    kind === 'hangarFront' ||
    kind === 'hangarCorner' ||
    kind === 'bungalow'
  ) {
    return null;
  }
  const box = buildingBox(mark, field);
  const laid = planDoor(kind, box.w, box.h);
  if (!laid) {
    return null;
  }
  const cx = yardX(field, x) + (laid.x + laid.w / 2 - box.w / 2);
  const foot = belowHorizon(y, field);
  const rx = Math.max(4, Math.round(laid.w * 0.9));
  const ry = Math.max(4, Math.round(laid.w * 1.05));
  return { cx, cy: foot + ry * 0.55, rx, ry };
}

function doorSpec(
  kind: BuildingKind,
  w: number,
  h: number,
): {
  wallX: number;
  wallW: number;
  along: number;
  wantW: number;
  top: number;
  found: number;
} | null {
  if (kind === 'cottage') {
    const wallX = Math.round(w * 0.06);
    return {
      wallX,
      wallW: w - wallX * 2,
      along: 0.62,
      wantW: Math.round(w * 0.16),
      top: Math.round(h * 0.4) + 2,
      found: foundation(kind, h),
    };
  }
  if (kind === 'manor') {
    const wallX = Math.round(w * 0.05);
    return {
      wallX,
      wallW: w - wallX * 2,
      along: 0.58,
      wantW: Math.round(w * 0.15),
      top: Math.round(h * 0.56) + 3,
      found: foundation(kind, h),
    };
  }
  if (kind === 'shed') {
    const wallX = Math.round(w * 0.08);
    return {
      wallX,
      wallW: w - wallX * 2,
      along: 0.52,
      wantW: Math.round(w * 0.22),
      top: Math.round(h * 0.38) + 2,
      found: foundation(kind, h),
    };
  }
  if (kind === 'hut') {
    const wallX = Math.round(w * 0.08);
    return {
      wallX,
      wallW: w - wallX * 2,
      along: 0.18,
      wantW: Math.round(w * 0.22),
      top: Math.round(h * 0.4) + 2,
      found: foundation(kind, h),
    };
  }
  if (kind === 'hangar' || kind === 'hangarFront') {
    const wallX = Math.round(w * 0.06);
    return {
      wallX,
      wallW: w - wallX * 2,
      along: 0.5,
      wantW: Math.round(w * 0.38),
      top: Math.round(h * 0.34) + 2,
      found: foundation('hangar', h),
    };
  }
  if (kind === 'hangarCorner') {
    const wallX = Math.round(w * 0.06);
    return {
      wallX,
      wallW: w - wallX * 2,
      along: 0.28,
      wantW: Math.round(w * 0.34),
      top: Math.round(h * 0.48),
      found: foundation(kind, h),
    };
  }
  return null;
}
