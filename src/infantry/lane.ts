import { waitMs, type InfantryGroup } from '../wave';
import type { Grunt } from './grunt';

export type SideLane = {
  groups: readonly InfantryGroup[];
  index: number;
  sent: number;
  nextAt: number;
};

export function sideLanes(groups: readonly InfantryGroup[]): SideLane[] {
  return (['left', 'right'] as const).flatMap((from) => {
    const side = groups.filter((group) => group.from === from);
    const first = side[0];
    if (!first) {
      return [];
    }
    return [{ groups: side, index: 0, sent: 0, nextAt: waitMs(first.gap) }];
  });
}

export function closeQueue(lanes: readonly SideLane[]): number {
  let left = 0;
  for (const lane of lanes) {
    while (lane.index < lane.groups.length) {
      const group = lane.groups[lane.index];
      if (!group) {
        break;
      }
      left += Math.max(0, group.count - lane.sent);
      lane.index += 1;
      lane.sent = 0;
    }
  }
  return left;
}

export function laggingDepth(lanes: readonly SideLane[]): number {
  if (lanes.length === 0) {
    return Number.MAX_SAFE_INTEGER;
  }
  return Math.min(...lanes.map((lane) => laneSpawnDepth(lane)));
}

export function dueLanes(
  lanes: readonly SideLane[],
  clock: number,
): SideLane[] {
  return lanes
    .filter((lane) => lane.index < lane.groups.length && clock >= lane.nextAt)
    .sort((a, b) => a.nextAt - b.nextAt);
}

export function releaseLane(
  lane: SideLane,
  clock: number,
  birth: (group: InfantryGroup) => Grunt,
): Grunt | null {
  const group = lane.groups[lane.index];
  if (!group) {
    return null;
  }
  const grunt = birth(group);
  lane.sent += 1;
  if (lane.sent < group.count) {
    lane.nextAt = clock + waitMs(group.step);
    return grunt;
  }
  lane.index += 1;
  lane.sent = 0;
  const next = lane.groups[lane.index];
  if (!next) {
    return grunt;
  }
  lane.nextAt = clock + waitMs(next.gap);
  return grunt;
}

function laneSpawnDepth(lane: SideLane): number {
  if (lane.index >= lane.groups.length) {
    return Number.MAX_SAFE_INTEGER;
  }
  if (lane.sent > 0) {
    return lane.index + 1;
  }
  return lane.index;
}
