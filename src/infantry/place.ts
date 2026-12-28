import { personHeight } from '../world/village';
import { infantry } from '../constants';
import {
  belowHorizon,
  fieldScale,
  wallTopY,
  type FrameLayout,
} from '../layout';
import type { Corpse } from './corpse';
import { runX, type Grunt } from './grunt';

export function placeBodies(
  units: readonly Grunt[],
  corpses: readonly Corpse[],
  view: FrameLayout,
): void {
  const field = view.field;
  const ceiling = wallTopY(view.track);
  for (const grunt of units) {
    place(grunt, runX(grunt), field, ceiling);
  }
  for (const corpse of corpses) {
    place(corpse, corpse.rx, field, ceiling);
  }
}

function place(
  body: Grunt | Corpse,
  rx: number,
  field: FrameLayout['field'],
  ceiling: number,
): void {
  body.x = field.x + rx * field.width;
  if (field.projected) {
    body.h = personHeight(body.lane);
    body.y = field.y + field.height * body.lane - body.h / 2;
  } else {
    // Как у домов, лишняя высота окна остаётся впереди.
    const y = field.y + belowHorizon(body.lane, field);
    const maxY = ceiling - (infantry.height * fieldScale(y, field)) / 2 - 6;
    body.y = Math.min(y, maxY);
    body.h = infantry.height * fieldScale(body.y, field);
  }
  body.w = (body.h * infantry.width) / infantry.height;
  body.drawHeight = Math.round(body.h);
}
