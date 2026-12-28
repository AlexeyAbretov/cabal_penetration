import { Pix } from '../../../gfx/pix';
import type { Ground } from '../../../ground';
import type { Rect } from '../../../layout';
import type { HouseMark, RailPost } from '../../../types';
import { project, roadHalfWidth } from '../../../world/camera';
import {
  groundOffset,
  localX,
  unit,
  villageView,
} from '../../../world/village';
import {
  dirtTone,
  fillSky,
  grassTone,
  houseYards,
  paintMountains,
  sow,
  yard,
  yardTone,
} from './earth';
import { fillRoad } from './roadPaint';
import { villageGround } from './ground';

function edges(y: number, width: number, height: number) {
  const half = roadHalfWidth(groundOffset(y, height));
  return { left: width / 2 - half, right: width / 2 + half };
}

function posts(side: number, staged: boolean, height: number): RailPost[] {
  const row = [];
  const field = villageView.field;
  // В бою жерди идут от камня до оград, на 52…72% глубины поля.
  const [near, far, step] = staged ? [816, 2040, 102] : [918, 1683, 255];
  for (let z = near; z <= far; z += step) {
    const p = project(side * 232, z);
    const w = Math.max(1, Math.round((6 * p.scale) / unit));
    row.push({
      x: Math.round(localX(p.x) - w / 2),
      y: Math.round(((p.y / unit - field.y) * height) / field.height),
      ph: Math.round((24 * p.scale) / unit),
      w,
    });
  }
  return row.reverse();
}

/** Земля и её проба используют одну кромку дороги и одни пятна у дверей. */
export function projectedGround(
  houses: readonly HouseMark[],
  staged: boolean,
): Ground {
  const field = villageView.field;
  let yardField = field;
  let yards = houseYards(houses, field);
  function yardsFor(area: Rect) {
    if (
      area.yardWidth !== yardField.yardWidth ||
      area.height !== yardField.height
    ) {
      yardField = area;
      yards = houseYards(houses, area);
    }
    return yards;
  }
  // Запас по бокам нужен только земле, чтобы при смене ширины
  // камни и цветы оставались на своих местах относительно дороги.
  let terrain: Pix | undefined;
  let depth = 0;
  return {
    ...villageGround(houses),
    rails: (_, height) => ({
      left: posts(-1, staged, height),
      right: posts(1, staged, height),
      fit: 1,
    }),
    at(x, y, area) {
      const tx = Math.floor(x);
      const gy = Math.floor(y - area.y);
      for (const spec of yardsFor(area)) {
        const tone = yardTone(tx, gy, spec);
        if (tone !== null) {
          return { tone, dirt: true };
        }
      }
      const edge = edges(gy, field.width, area.height);
      const dirt = tx >= edge.left && tx <= edge.right;
      return { tone: dirt ? dirtTone(tx, gy, edge) : grassTone(tx, gy), dirt };
    },
    panorama(width, sky, earth, area) {
      const pix = new Pix(width, sky + earth);
      const skyPix = fillSky(width, sky);
      paintMountains(skyPix, sky);
      pix.data.set(skyPix.data);
      const w = Math.max(1024, width);
      if (
        !terrain ||
        terrain.w !== w ||
        terrain.h !== earth ||
        depth !== area.height
      ) {
        depth = area.height;
        const pad = (w - field.width) / 2;
        const roadAt = (y: number) => edges(y, w, depth);
        const ground = fillRoad(w, earth, roadAt, (x, y, on, edge) =>
          on && edge
            ? dirtTone(x - pad, y, edges(y, field.width, depth))
            : grassTone(x - pad, y),
        );
        sow(ground.pix, ground.road, w, earth, 1, roadAt);
        terrain = ground.pix;
      }
      const inset = (w - width) / 2;
      for (let y = 0; y < earth; y += 1) {
        const start = (y * w + inset) * 4;
        const row = terrain.data.subarray(start, start + width * 4);
        pix.data.set(row, (sky + y) * width * 4);
      }
      const pad = (width - field.width) / 2;
      for (const spec of yardsFor(area)) {
        yard(pix, { ...spec, cx: spec.cx + pad, cy: spec.cy + sky });
      }
      return pix;
    },
  };
}
