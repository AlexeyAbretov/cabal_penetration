import { palette } from '../../../palette';
import type { Ground } from '../../../ground';
import { belowHorizon, fitScale, refPx, type Rect } from '../../../layout';
import type { RailPost, RailLayout, HouseMark } from '../../../types';
import { hash, Pix, stamp } from '../../../gfx/pix';
import { fillRoad, roadGroundAt, wornAtDoor } from './roadPaint';
import {
  dirtTone,
  fillSky,
  grassTone,
  houseYards,
  paintMountains,
  roadEdges,
  sow,
  yard,
  type YardSpec,
} from './earth';

/**
 * Земля деревни, картинка 1-1. Не рип.
 * Дорога сходится в точку на горизонте. Крыши и кроны заходят на небо,
 * растения заполняют двор. Штакетник, жерди, бочки, печь, деревья и камень
 * ставит бой.
 * Врагов на этом слое нет.
 */
export function villageGround(houses: readonly HouseMark[]): Ground {
  return {
    backdrop: (width, skyH, fieldH) =>
      paintBackdrop(houses, width, skyH, fieldH),
    track: paintTrack,
    at: groundAt,
    rails: railLayout,
  };
}

/** Небо и поле одним листом. Кроны деревьев рисует бой, не этот лист. */
function paintBackdrop(
  houses: readonly HouseMark[],
  w: number,
  skyH: number,
  fieldH: number,
): Pix {
  const pix = new Pix(w, Math.max(1, skyH + fieldH));
  if (skyH > 0) {
    stamp(pix, paintSky(w, skyH), 0, 0);
  }
  if (fieldH > 0) {
    stamp(pix, paintField(houses, w, fieldH), 0, skyH);
  }
  return pix;
}

function paintSky(w: number, h: number): Pix {
  const pix = fillSky(w, h);
  paintMountains(pix, h);
  return pix;
}

/**
 * Земля под ногами — нижние ряды той же дороги и того же газона, без своей
 * кромки.
 */
function paintTrack(w: number, h: number, fieldH: number): Pix {
  const groundH = Math.max(1, fieldH);
  return fillRoad(
    w,
    h,
    (y) => roadEdges(fieldH + y, w, groundH, true),
    (x, y, on, edges) => {
      const gy = fieldH + y;
      return on && edges ? dirtTone(x, gy, edges) : grassTone(x, gy);
    },
  ).pix;
}

function paintField(houses: readonly HouseMark[], w: number, h: number): Pix {
  const { pix, road: dirt } = fillRoad(
    w,
    h,
    (y) => roadEdges(y, w, h),
    (x, y, on, edges) =>
      on && edges ? dirtTone(x, y, edges) : grassTone(x, y),
  );

  const field: Rect = { x: 0, y: 0, width: w, height: h };
  const fit = fitScale(field);
  sow(pix, dirt, w, h, fit);
  doorYards = houseYards(houses, field);
  for (const spec of doorYards) {
    yard(pix, spec);
  }
  crops(pix, Math.round(w * 0.03), Math.round(h * 0.58), fit);
  return pix;
}

/** Пятна у дверей. Посадка дома берёт их цвет, а не газон поверх жёлтого. */
let doorYards: YardSpec[] = [];

function wornTone(x: number, y: number): number | null {
  return wornAtDoor(doorYards, x, y);
}

/**
 * Цвет уже нарисованной земли в точке кадра.
 * Тот же газон и та же дорога, что в листе картинки: посадка забора
 * перекрывает кромку спрайта этими пикселями, а не своим пятном.
 */
function groundAt(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
): { tone: number; dirt: boolean } {
  return roadGroundAt(
    x,
    y,
    field,
    track,
    wornTone,
    (tx, gy, w, h, foreground) => {
      const edges = roadEdges(gy, w, h, foreground);
      const dirt = tx >= edges.left && tx <= edges.right;
      const tone = dirt ? dirtTone(tx, gy, edges) : grassTone(tx, gy);
      return { tone, dirt };
    },
    palette.grass,
  );
}

/**
 * Столбы жердей слева и справа от кромки этой дороги.
 * Те же места, что раньше были впечатаны в землю. Бой рисует их сам.
 * Отступ снизу делится на множитель экрана: иначе на 1.2 остаётся один столб.
 */
function railLayout(w: number, h: number): RailLayout {
  const field: Rect = { x: 0, y: 0, width: w, height: h };
  const fit = fitScale(field);
  const top = Math.round(belowHorizon(0.52, field));
  const step = Math.max(1, Math.round(28 * fit));
  const tail = Math.max(1, Math.round(refPx(64) * fit));
  const left: RailPost[] = [];
  const right: RailPost[] = [];
  for (let y = top; y < h - tail; y += step) {
    const edges = roadEdges(y, w, h);
    const ph = Math.round((12 + 16 * (y / h)) * fit);
    const postW = Math.max(2, Math.round(3 * fit));
    left.push({ x: Math.round(edges.left - postW - 2), y, ph, w: postW });
    right.push({ x: Math.round(edges.right + 2), y, ph, w: postW });
  }
  return { left, right, fit };
}

function crops(pix: Pix, x: number, ground: number, fit: number): void {
  const n = 7;
  const gap = Math.max(4, Math.round(6 * fit));
  for (let i = 0; i < n; i += 1) {
    const px0 = x + i * gap;
    const h = 4 + (hash(px0, ground) % 3);
    for (let k = 0; k < h; k += 1) {
      pix.px(px0, ground - k, k < 2 ? palette.leafDark : palette.leaf);
    }
    pix.px(px0 - 1, ground - h, palette.leafLite);
    pix.px(px0 + 1, ground - h, palette.leafLite);
    pix.px(px0, ground - h - 1, palette.leafLite);
  }
}
