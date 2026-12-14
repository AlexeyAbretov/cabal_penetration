import { diver } from '../constants';
import {
  diverClip,
  diverClipCount,
  diverStand,
  type DiverClip,
} from '../diverSheet';
import { scaleHp } from '../difficulty';
import type { WaterAt } from '../ground';
import { belowHorizon, type FrameLayout } from '../layout';
import { waitMs, type DiverGroup } from '../wave';

export type Phase =
  | 'rise'
  | 'run'
  | 'hold'
  | 'aim'
  | 'burst'
  | 'recover'
  | 'sink'
  | 'deep'
  | 'die';

export type Span = { left: number; right: number };

export type Swimmer = {
  alive: boolean;
  hp: number;
  score: number;
  lane: number;
  heading: -1 | 1;
  sx: number;
  tx: number;
  moveT: number;
  runMs: number;
  phase: Phase;
  wait: number;
  anim: number;
  /** Пуля этого залпа уже вышла. */
  fired: boolean;
  /** Стоит на месте: всплытие, выстрел, погружение. */
  still: boolean;
  shoreL: number;
  shoreR: number;
  x: number;
  /** Кромка воды. Над ней виден ствол, ниже пиксели не рисуются. */
  y: number;
};

export type DiverQueue = {
  groups: readonly DiverGroup[];
  index: number;
  sent: number;
  nextAt: number;
};

/** Сколько фигур эта группа держит на воде сразу. */
export function diverCap(group: DiverGroup): number {
  const raw = group.cap;
  if (raw === undefined || !(raw > 0)) {
    return diver.cap;
  }
  return Math.max(1, Math.floor(raw));
}

/**
 * Потолок живых на картинке.
 * Сумма по группам: у одной группы это её cap.
 */
export function pictureCap(groups: readonly DiverGroup[]): number {
  if (groups.length === 0) {
    return diver.cap;
  }
  let cap = 0;
  for (const group of groups) {
    cap += diverCap(group);
  }
  return cap;
}

export function openQueue(groups: readonly DiverGroup[]): DiverQueue {
  const first = groups[0];
  return {
    groups,
    index: 0,
    sent: 0,
    nextAt: first ? waitMs(first.gap) : 0,
  };
}

export function dropQueue(queue: DiverQueue): number {
  let left = 0;
  while (queue.index < queue.groups.length) {
    const group = queue.groups[queue.index];
    if (!group) {
      break;
    }
    left += Math.max(0, group.count - queue.sent);
    queue.index += 1;
    queue.sent = 0;
  }
  return left;
}

export function queueDue(queue: DiverQueue, clock: number): boolean {
  return queue.index < queue.groups.length && clock >= queue.nextAt;
}

/** Группа, из которой только что забрали бойца. Нет — очередь кончилась. */
export function takeSpawn(queue: DiverQueue, clock: number): DiverGroup | null {
  const group = queue.groups[queue.index];
  if (!group) {
    return null;
  }
  queue.sent += 1;
  if (queue.sent < group.count) {
    queue.nextAt = clock + waitMs(group.step);
    return group;
  }
  queue.index += 1;
  queue.sent = 0;
  const next = queue.groups[queue.index];
  queue.nextAt = clock + (next ? waitMs(next.gap) : 0);
  return group;
}

export function retrySpawn(queue: DiverQueue, clock: number): void {
  queue.nextAt = clock + 400;
}

export function placeSwimmer(swimmer: Swimmer, view: FrameLayout): void {
  const field = view.field;
  const u =
    swimmer.moveT >= 1 ? 1 : 1 - (1 - swimmer.moveT) * (1 - swimmer.moveT);
  const rx = swimmer.sx + (swimmer.tx - swimmer.sx) * u;
  swimmer.x = field.x + rx * field.width;
  swimmer.y = field.y + belowHorizon(swimmer.lane, field);
}

/**
 * Самый широкий участок открытой воды на этой глубине.
 * Узкая лужа не годится: телу негде пройти.
 */
export function findSpan(
  view: FrameLayout,
  lane: number,
  water: WaterAt,
): Span | null {
  const samples = 50;
  let best: Span | null = null;
  let runStart = -1;
  for (let i = 0; i <= samples; i += 1) {
    const rx = i / samples;
    const wet = i < samples && wetAt(view, lane, rx, water);
    if (wet && runStart < 0) {
      runStart = rx;
    }
    if (!wet && runStart >= 0) {
      best = wider(best, { left: runStart, right: (i - 1) / samples });
      runStart = -1;
    }
  }
  if (!best) {
    return null;
  }
  const left = best.left + diver.shore;
  const right = best.right - diver.shore;
  if (right - left < 0.06) {
    return null;
  }
  return { left, right };
}

export function birthSwimmer(
  lane: number,
  span: Span,
  hpMul: number,
  still: boolean,
): Swimmer {
  const rx = span.left + Math.random() * (span.right - span.left);
  const heading: -1 | 1 = Math.random() < 0.5 ? 1 : -1;
  return {
    alive: true,
    hp: scaleHp(diver.hp, hpMul),
    score: diver.score,
    lane,
    heading,
    sx: rx,
    tx: rx,
    moveT: 1,
    runMs: 1,
    phase: 'rise',
    wait: 0,
    anim: 0,
    fired: false,
    still,
    shoreL: span.left,
    shoreR: span.right,
    x: 0,
    y: 0,
  };
}

/** После всплытия — перебежка внутри найденной воды. */
export function beginRun(swimmer: Swimmer): void {
  const from = swimmer.sx;
  const leg = nextLeg(from, swimmer.heading, swimmer.shoreL, swimmer.shoreR);
  swimmer.sx = from;
  swimmer.tx = leg.to;
  swimmer.heading = leg.heading;
  swimmer.moveT = 0;
  swimmer.runMs = legMs(Math.abs(leg.to - from));
  swimmer.phase = 'run';
  swimmer.anim = 0;
  swimmer.fired = false;
}

/** После выстрела или если стрелять некуда — вниз, без шага. */
export function beginSink(swimmer: Swimmer): void {
  swimmer.phase = 'sink';
  swimmer.anim = 0;
  swimmer.fired = false;
}

/** Снова из глубины на том же месте. */
export function beginRise(swimmer: Swimmer): void {
  swimmer.phase = 'rise';
  swimmer.anim = 0;
  swimmer.fired = false;
}

export function resumeRun(swimmer: Swimmer): void {
  const from = swimmer.tx;
  const heading = Math.random() < 0.5 ? swimmer.heading : flip(swimmer.heading);
  const leg = nextLeg(from, heading, swimmer.shoreL, swimmer.shoreR);
  swimmer.sx = from;
  swimmer.tx = leg.to;
  swimmer.heading = leg.heading;
  swimmer.moveT = 0;
  swimmer.runMs = legMs(Math.abs(leg.to - from));
  swimmer.phase = 'run';
  swimmer.anim = 0;
  swimmer.fired = false;
}

export function poseOf(swimmer: Swimmer): {
  key: string;
  flip: boolean;
  shown: number;
} {
  const shown = shownOf(swimmer);
  if (swimmer.phase === 'run') {
    const frame = Math.floor(swimmer.anim / diver.runFrameMs);
    return {
      key: clipKey('run', frame),
      flip: swimmer.heading < 0,
      shown,
    };
  }
  if (swimmer.phase === 'burst') {
    const frame = Math.floor(swimmer.anim / diver.shootFrameMs);
    return { key: clipKey('shoot', frame), flip: false, shown };
  }
  if (swimmer.phase === 'die') {
    const frame = Math.floor(swimmer.anim / diver.deadFrameMs);
    return { key: clipKey('dead', frame), flip: false, shown };
  }
  return { key: diverStand.key, flip: false, shown };
}

export function shownOf(swimmer: Swimmer): number {
  if (swimmer.phase === 'deep') {
    return 0;
  }
  if (swimmer.phase === 'sink') {
    const t = Math.min(1, swimmer.anim / diver.sinkMs);
    return diver.shown * (1 - t);
  }
  if (swimmer.phase === 'rise') {
    const t = Math.min(1, swimmer.anim / diver.riseMs);
    const from = swimmer.still ? 0 : diver.peek;
    return from + (diver.shown - from) * t;
  }
  return diver.shown;
}

function clipKey(pose: DiverClip, frame: number): string {
  const count = diverClipCount[pose];
  const index = Math.min(count - 1, Math.max(0, frame));
  return diverClip(pose, index).key;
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

function wider(best: Span | null, next: Span): Span {
  if (!best || next.right - next.left > best.right - best.left) {
    return next;
  }
  return best;
}

function nextLeg(
  from: number,
  heading: -1 | 1,
  left: number,
  right: number,
): { heading: -1 | 1; to: number } {
  const width = Math.max(0, right - left);
  const minLeg = Math.min(diver.leg.min, width * 0.35);
  const room = heading > 0 ? right - from : from - left;
  const face = room < minLeg ? flip(heading) : heading;
  const span = Math.max(0, face > 0 ? right - from : from - left);
  const want = minLeg + Math.random() * Math.max(0, diver.leg.max - minLeg);
  return { heading: face, to: from + face * Math.min(span, want) };
}

function flip(heading: -1 | 1): -1 | 1 {
  return heading > 0 ? -1 : 1;
}

function legMs(distance: number): number {
  return Math.max(280, (distance / diver.speed) * 1000);
}
