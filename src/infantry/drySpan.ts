import { infantry } from '../constants';
import type { WaterAt } from '../ground';
import { belowHorizon, type FrameLayout } from '../layout';

export type MarchBounds = {
  left: number;
  right: number;
};

/**
 * Горизонтальный коридор бега на этой глубине: сухой песок без моря и пруда.
 * Без воды — обычные поля edge у краёв кадра.
 */
export function marchBounds(
  view: FrameLayout | null,
  lane: number,
  water: WaterAt | null,
): MarchBounds {
  const edge = defaultBounds();
  if (!view || !water) {
    return edge;
  }
  const dry = findDry(view, lane, water);
  if (!dry) {
    return edge;
  }
  const left = dry.left + infantry.shore;
  const right = dry.right - infantry.shore;
  if (right - left < infantry.leg.min * 0.5) {
    return edge;
  }
  return {
    left: Math.max(edge.left, left),
    right: Math.min(edge.right, right),
  };
}

function defaultBounds(): MarchBounds {
  return { left: infantry.edge, right: 1 - infantry.edge };
}

function findDry(
  view: FrameLayout,
  lane: number,
  water: WaterAt,
): MarchBounds | null {
  const samples = 50;
  let best: MarchBounds | null = null;
  let runStart = -1;
  for (let i = 0; i <= samples; i += 1) {
    const rx = i / samples;
    const dry = i < samples && !wetAt(view, lane, rx, water);
    if (dry && runStart < 0) {
      runStart = rx;
    }
    if (!dry && runStart >= 0) {
      best = wider(best, { left: runStart, right: (i - 1) / samples });
      runStart = -1;
    }
  }
  if (runStart >= 0) {
    best = wider(best, { left: runStart, right: 1 });
  }
  return best;
}

function wetAt(
  view: FrameLayout,
  lane: number,
  rx: number,
  water: WaterAt,
): boolean {
  const field = view.field;
  const x = field.x + rx * field.width;
  const y = field.y + belowHorizon(lane, field);
  return water(x, y, field, view.track);
}

function wider(best: MarchBounds | null, next: MarchBounds): MarchBounds {
  if (!best || next.right - next.left > best.right - best.left) {
    return next;
  }
  return best;
}
