import { personHeight } from '../world/village';
import { infantry } from '../constants';
import {
  belowHorizon,
  fieldScale,
  wallTopY,
  type FrameLayout,
} from '../layout';
import type { Corpse } from './corpse';
import type { Grunt } from './grunt';

export function placeBodies(
  units: readonly Grunt[],
  corpses: readonly Corpse[],
  view: FrameLayout,
): void {
  const field = view.field;
  const ceiling = wallTopY(view.track);
  for (const grunt of units) {
    const u = grunt.moveT >= 1 ? 1 : 1 - (1 - grunt.moveT) * (1 - grunt.moveT);
    const rx = grunt.sx + (grunt.tx - grunt.sx) * u;
    if (field.projected) {
      placeProjected(grunt, rx, field);
      continue;
    }
    // Та же шкала, что у домов: доля опорного поля от горизонта.
    // Лишняя высота окна остаётся впереди и полосу не опускает.
    let y = field.y + belowHorizon(grunt.lane, field);
    let scale = fieldScale(y, field);
    const maxY = ceiling - (infantry.height * scale) / 2 - 6;
    if (y > maxY) {
      y = maxY;
      scale = fieldScale(y, field);
    }
    grunt.x = field.x + rx * field.width;
    grunt.y = y;
    grunt.w = infantry.width * scale;
    grunt.h = infantry.height * scale;
  }
  for (const corpse of corpses) {
    if (field.projected) {
      placeProjected(corpse, corpse.rx, field);
    } else {
      placeCorpse(corpse, field, ceiling);
    }
  }
}

function placeProjected(
  body: Grunt | Corpse,
  rx: number,
  field: FrameLayout['field'],
): void {
  body.h = personHeight(body.lane);
  body.w = (body.h * infantry.width) / infantry.height;
  body.x = field.x + rx * field.width;
  body.y = field.y + field.height * body.lane - body.h / 2;
  body.drawHeight = Math.round(body.h);
}

function placeCorpse(
  corpse: Corpse,
  field: FrameLayout['field'],
  ceiling: number,
): void {
  let y = field.y + belowHorizon(corpse.lane, field);
  let scale = fieldScale(y, field);
  const maxY = ceiling - (infantry.height * scale) / 2 - 6;
  if (y > maxY) {
    y = maxY;
    scale = fieldScale(y, field);
  }
  corpse.x = field.x + corpse.rx * field.width;
  corpse.y = y;
  corpse.w = infantry.width * scale;
  corpse.h = infantry.height * scale;
}
