import { kiln as kilnStats } from '../../constants';
import type { KilnMark } from '../../types/index';
import { type DomeFacadeSpec, type DomeUnit } from '../facadeBuilding';
import { paintKilnDome, paintKilnRubble } from '../kilnDraw';
import type { RuinFire } from '../ruinFire';

export type KilnFacadeHooks = {
  fire: RuinFire;
  ignite: (unit: DomeUnit<KilnMark>) => void;
};

export function kilnDomeSpec(hooks: KilnFacadeHooks): DomeFacadeSpec<KilnMark> {
  return {
    idPrefix: 'kiln',
    blasts: kilnStats.blasts,
    breakScore: kilnStats.score,
    collapseMs: kilnStats.collapseMs,
    radius: kilnStats.radius,
    scrap: kilnStats.scrap,
    debrisKind: 'brick',
    rootDepth: 0.45,
    seatDepth: 0.5,
    dustDepth: 0.6,
    paintDome: paintKilnDome,
    paintScrapPile: paintKilnRubble,
    onScrap: (unit) => hooks.ignite(unit),
    onStep: (delta) => {
      hooks.fire.step(delta);
    },
    onDraw: () => {
      hooks.fire.draw();
    },
  };
}
