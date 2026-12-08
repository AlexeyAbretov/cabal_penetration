import type { Rect } from '../../../layout';
import { Pix } from '../../../gfx/pix';
import { yardTone, type YardSpec } from './earth';

/** Кромки полосы. Нет кромок — пиксель не на дороге. */
export type Band = { left: number; right: number };

/**
 * Полоса дороги и обочина. Тон и кромки задаёт уровень: трек считает
 * свой `y` от поля, поле — от своего верха.
 */
export function fillRoad(
  w: number,
  h: number,
  edgesAt: (y: number) => Band | null | undefined,
  toneAt: (x: number, y: number, onRoad: boolean, edges: Band | null) => number,
): { pix: Pix; road: Uint8Array } {
  const pix = new Pix(w, h);
  const road = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const edges = edgesAt(y) ?? null;
    for (let x = 0; x < w; x += 1) {
      const onRoad = !!edges && x >= edges.left && x <= edges.right;
      if (onRoad) {
        road[y * w + x] = 1;
      }
      pix.px(x, y, toneAt(x, y, onRoad, edges));
    }
  }
  return { pix, road };
}

/** Пятно у двери. Первое попавшее перебивает газон. */
export function wornAtDoor(
  yards: readonly YardSpec[],
  x: number,
  y: number,
): number | null {
  for (const spec of yards) {
    const tone = yardTone(x, y, spec);
    if (tone !== null) {
      return tone;
    }
  }
  return null;
}

/**
 * Выше трека — пятно двора. На треке и на поле — кромки и тон уровня.
 * `above` — цвет над полем, куда кромки не достают.
 */
export function roadGroundAt(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
  worn: (x: number, y: number) => number | null,
  sample: (
    tx: number,
    gy: number,
    w: number,
    h: number,
    foreground: boolean,
  ) => { tone: number; dirt: boolean },
  above: number,
): { tone: number; dirt: boolean } {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (yi < track.y) {
    const tone = worn(xi - field.x, yi - field.y);
    if (tone !== null) {
      return { tone, dirt: true };
    }
  }
  if (yi >= track.y) {
    const gy = field.height + (yi - track.y);
    const tx = xi - track.x;
    return sample(tx, gy, track.width, field.height, true);
  }
  const gy = yi - field.y;
  const tx = xi - field.x;
  if (gy < 0) {
    return { tone: above, dirt: false };
  }
  return sample(tx, gy, field.width, field.height, false);
}
