import { diver } from '../constants';
import { readNum, readRecord } from '../fieldSnapshot';
import { pictureCap, type DiverQueue, type Phase, type Swimmer } from './wade';

export type DiverNote = {
  clock: number;
  index: number;
  sent: number;
  nextAt: number;
  units: {
    hp: number;
    lane: number;
    heading: -1 | 1;
    sx: number;
    tx: number;
    moveT: number;
    runMs: number;
    phase: Phase;
    wait: number;
    anim: number;
    fired: boolean;
    still: boolean;
    shoreL: number;
    shoreR: number;
  }[];
};

const phases: readonly Phase[] = [
  'rise',
  'run',
  'hold',
  'aim',
  'burst',
  'recover',
  'sink',
  'deep',
];

export function noteDivers(
  clock: number,
  queue: DiverQueue,
  units: readonly Swimmer[],
): DiverNote {
  return {
    clock,
    index: queue.index,
    sent: queue.sent,
    nextAt: queue.nextAt,
    units: units
      .filter((swimmer) => swimmer.alive)
      .map((swimmer) => ({
        hp: swimmer.hp,
        lane: swimmer.lane,
        heading: swimmer.heading,
        sx: swimmer.sx,
        tx: swimmer.tx,
        moveT: swimmer.moveT,
        runMs: swimmer.runMs,
        phase: swimmer.phase === 'die' ? 'hold' : swimmer.phase,
        wait: swimmer.wait,
        anim: swimmer.anim,
        fired: swimmer.fired,
        still: swimmer.still,
        shoreL: swimmer.shoreL,
        shoreR: swimmer.shoreR,
      })),
  };
}

export function recallDivers(
  data: unknown,
  queue: DiverQueue,
): { clock: number; units: Swimmer[] } | null {
  const row = readRecord(data);
  if (!row) {
    return null;
  }
  const clock = Math.max(0, readNum(row.clock) ?? 0);
  const index = readNum(row.index);
  const sent = readNum(row.sent);
  const nextAt = readNum(row.nextAt);
  if (index !== null) {
    queue.index = Math.min(queue.groups.length, Math.max(0, Math.floor(index)));
  }
  if (sent !== null) {
    queue.sent = Math.max(0, Math.floor(sent));
  }
  if (nextAt !== null) {
    queue.nextAt = Math.max(0, nextAt);
  }
  if (!Array.isArray(row.units)) {
    return { clock, units: [] };
  }
  const units: Swimmer[] = [];
  for (const item of row.units) {
    if (units.length >= pictureCap(queue.groups)) {
      break;
    }
    const saved = readRecord(item);
    const swimmer = saved ? readSwimmer(saved) : null;
    if (swimmer) {
      units.push(swimmer);
    }
  }
  return { clock, units };
}

function readSwimmer(saved: Record<string, unknown>): Swimmer | null {
  const hp = readNum(saved.hp);
  const lane = readNum(saved.lane);
  const sx = readNum(saved.sx);
  const tx = readNum(saved.tx);
  const moveT = readNum(saved.moveT);
  const runMs = readNum(saved.runMs);
  const shoreL = readNum(saved.shoreL);
  const shoreR = readNum(saved.shoreR);
  if (
    hp === null ||
    hp <= 0 ||
    lane === null ||
    sx === null ||
    tx === null ||
    moveT === null ||
    runMs === null ||
    shoreL === null ||
    shoreR === null ||
    shoreR - shoreL < 0.06
  ) {
    return null;
  }
  const wait = readNum(saved.wait);
  const anim = readNum(saved.anim);
  return {
    alive: true,
    hp,
    score: diver.score,
    lane,
    heading: saved.heading === -1 ? -1 : 1,
    sx,
    tx,
    moveT: Math.min(1, Math.max(0, moveT)),
    runMs: Math.max(1, runMs),
    phase: phaseOf(saved.phase),
    wait: wait === null ? 0 : Math.max(0, wait),
    anim: anim === null ? 0 : Math.max(0, anim),
    fired: saved.fired === true,
    still: saved.still === true,
    shoreL,
    shoreR,
    x: 0,
    y: 0,
  };
}

function phaseOf(value: unknown): Phase {
  return phases.includes(value as Phase) ? (value as Phase) : 'hold';
}
