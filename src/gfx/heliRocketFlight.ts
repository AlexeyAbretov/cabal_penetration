import Phaser from 'phaser';
import { segmentHitsBlock, type FlightBlock } from '../combat';

/** Как BuggyRocket и вертолёт в tank-penetration. */
export const heliRocketGuide = {
  turnRate: 2.4,
  climbMs: 520,
  climb: 0.85,
  spreadHold: 220,
  speed: 340,
  hitDist: 16,
} as const;

export type HeliRocketState = {
  x: number;
  y: number;
  angle: number;
  spread: number;
  aimX: number;
  aimY: number;
  speed: number;
  elapsed: number;
  puffMs: number;
};

export type HeliRocketBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  climbFloorY: number;
};

export type HeliRocketStep = {
  x: number;
  y: number;
  angle: number;
  section: number | null;
  arrived: boolean;
};

function desiredAngle(
  state: HeliRocketState,
  bounds: HeliRocketBounds,
): number {
  const dx = state.aimX - state.x;
  const dy = state.aimY - state.y;
  const dist = Math.hypot(dx, dy) || 1;
  let aimY = dy;
  const flown = state.elapsed;
  if (flown < heliRocketGuide.climbMs && state.y > bounds.climbFloorY) {
    const lift = heliRocketGuide.climb * (1 - flown / heliRocketGuide.climbMs);
    aimY -= dist * lift;
  }
  const fade =
    dist > heliRocketGuide.spreadHold ? 1 : dist / heliRocketGuide.spreadHold;
  return Math.atan2(aimY, dx) + state.spread * fade;
}

function keepInside(
  angle: number,
  x: number,
  y: number,
  targetX: number,
  bounds: HeliRocketBounds,
): number {
  const look = 28;
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  if (y + dy * look < bounds.minY && dy < 0) {
    dy = 0;
  }
  if (y + dy * look > bounds.maxY && dy > 0) {
    dy = 0;
  }
  if (x + dx * look < bounds.minX && dx < 0) {
    dx = 0;
  }
  if (x + dx * look > bounds.maxX && dx > 0) {
    dx = 0;
  }
  if (dx * dx + dy * dy < 1e-4) {
    dx = targetX - x;
    dy = 0;
  }
  return Math.atan2(dy, dx);
}

export function stepHeliRocket(
  state: HeliRocketState,
  delta: number,
  blocks: readonly FlightBlock[],
  bounds: HeliRocketBounds,
): HeliRocketStep {
  const desired = desiredAngle(state, bounds);
  const maxTurn = heliRocketGuide.turnRate * (delta / 1000);
  const turn = Phaser.Math.Clamp(
    Phaser.Math.Angle.Wrap(desired - state.angle),
    -maxTurn,
    maxTurn,
  );
  state.angle = keepInside(
    state.angle + turn,
    state.x,
    state.y,
    state.aimX,
    bounds,
  );
  const step = state.speed * (delta / 1000);
  const prevX = state.x;
  const prevY = state.y;
  state.x += Math.cos(state.angle) * step;
  state.y += Math.sin(state.angle) * step;
  state.elapsed += delta;
  const wall = segmentHitsBlock(prevX, prevY, state.x, state.y, blocks);
  if (wall) {
    state.x = wall.x;
    state.y = wall.y;
    return {
      x: state.x,
      y: state.y,
      angle: state.angle,
      section: wall.section,
      arrived: true,
    };
  }
  const dist = Math.hypot(state.aimX - state.x, state.aimY - state.y);
  if (dist <= heliRocketGuide.hitDist) {
    state.x = state.aimX;
    state.y = state.aimY;
    return {
      x: state.x,
      y: state.y,
      angle: state.angle,
      section: null,
      arrived: true,
    };
  }
  return {
    x: state.x,
    y: state.y,
    angle: state.angle,
    section: null,
    arrived: false,
  };
}
