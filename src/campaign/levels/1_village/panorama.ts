import { Pix, stamp } from '../../../gfx/pix';
import type { Ground } from '../../../ground';
import type { HouseMark, RailPost } from '../../../types';
import { project, roadHalfWidth } from '../../../world/camera';
import { localX, unit, villageView } from '../../../world/village';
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

function edges(y: number, width: number) {
  const half = roadHalfWidth(y);
  return { left: width / 2 - half, right: width / 2 + half };
}

function posts(side: number): RailPost[] {
  const row = [];
  for (let z = 816; z <= 2040; z += 102) {
    const p = project(side * 232, z);
    const w = Math.max(1, Math.round((6 * p.scale) / unit));
    row.push({
      x: Math.round(localX(p.x) - w / 2),
      y: Math.round(p.y / unit - villageView.field.y),
      ph: Math.round((24 * p.scale) / unit),
      w,
    });
  }
  return row.reverse();
}

/** Земля и её проба используют одну кромку. Поля за краями декоративные. */
export function projectedGround(houses: readonly HouseMark[]): Ground {
  const field = villageView.field;
  const yards = houseYards(houses, field);
  return {
    ...villageGround(houses),
    rails: () => ({ left: posts(-1), right: posts(1), fit: 1 }),
    at(x, y) {
      const tx = Math.floor(x);
      const gy = Math.floor(y - field.y);
      for (const spec of yards) {
        const tone = yardTone(tx, gy, spec);
        if (tone !== null) {
          return { tone, dirt: true };
        }
      }
      const edge = edges(gy, field.width);
      const dirt = tx >= edge.left && tx <= edge.right;
      return { tone: dirt ? dirtTone(tx, gy, edge) : grassTone(tx, gy), dirt };
    },
    panorama(width, sky, earth) {
      const pad = (width - field.width) / 2;
      const pix = new Pix(width, sky + earth);
      const skyPix = fillSky(width, sky);
      paintMountains(skyPix, sky);
      stamp(pix, skyPix, 0, 0);
      const ground = fillRoad(
        width,
        earth,
        (y) => edges(y, width),
        (x, y, on, edge) =>
          on && edge
            ? dirtTone(x - pad, y, edges(y, field.width))
            : grassTone(x - pad, y),
      );
      sow(ground.pix, ground.road, width, earth, 1, edges);
      for (const spec of yards) {
        yard(ground.pix, { ...spec, cx: spec.cx + pad });
      }
      stamp(pix, ground.pix, 0, sky);
      return pix;
    },
  };
}
