import { infantry } from '../constants';
import { readNum, readRecord } from '../fieldSnapshot';
import { infantryLooks } from '../infantrySheet';
import type { Grunt, Phase } from './grunt';
import type { SideLane } from './lane';

export type InfantryNote = {
  clock: number;
  lanes: { index: number; sent: number; nextAt: number }[];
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
    look: number;
  }[];
};

const phases: readonly Phase[] = ['run', 'hold', 'aim', 'burst', 'recover'];

export function noteInfantry(
  clock: number,
  lanes: readonly SideLane[],
  units: readonly Grunt[],
): InfantryNote {
  return {
    clock,
    lanes: lanes.map((lane) => ({
      index: lane.index,
      sent: lane.sent,
      nextAt: lane.nextAt,
    })),
    units: units
      .filter((grunt) => grunt.alive)
      .map((grunt) => ({
        hp: grunt.hp,
        lane: grunt.lane,
        heading: grunt.heading,
        sx: grunt.sx,
        tx: grunt.tx,
        moveT: grunt.moveT,
        runMs: grunt.runMs,
        phase: grunt.phase,
        wait: grunt.wait,
        anim: grunt.anim,
        look: grunt.look,
      })),
  };
}

export type InfantryRecall = {
  clock: number | null;
  units: Grunt[] | null;
};

/**
 * Живые и то, что ещё не вышло. Трупы и пули в воздухе не возвращаются:
 * полоска уже помнит убитых, выстрел в полёте просто пропадает.
 */
export function recallInfantry(
  data: unknown,
  lanes: readonly SideLane[],
): InfantryRecall | null {
  const row = readRecord(data);
  if (!row) {
    return null;
  }
  let clock: number | null = null;
  const clockNum = readNum(row.clock);
  if (clockNum !== null) {
    clock = Math.max(0, clockNum);
  }
  if (Array.isArray(row.lanes) && row.lanes.length === lanes.length) {
    row.lanes.forEach((item, index) => {
      const lane = lanes[index];
      const saved = readRecord(item);
      if (!lane || !saved) {
        return;
      }
      const at = readNum(saved.index);
      const sent = readNum(saved.sent);
      const nextAt = readNum(saved.nextAt);
      if (at !== null) {
        lane.index = Math.min(lane.groups.length, Math.max(0, Math.floor(at)));
      }
      if (sent !== null) {
        lane.sent = Math.max(0, Math.floor(sent));
      }
      if (nextAt !== null) {
        lane.nextAt = Math.max(0, nextAt);
      }
    });
  }
  if (!Array.isArray(row.units)) {
    return { clock, units: null };
  }
  const units: Grunt[] = [];
  for (const item of row.units) {
    if (units.length >= infantry.cap) {
      break;
    }
    const saved = readRecord(item);
    if (!saved) {
      continue;
    }
    const hp = readNum(saved.hp);
    const lane = readNum(saved.lane);
    const sx = readNum(saved.sx);
    const tx = readNum(saved.tx);
    const moveT = readNum(saved.moveT);
    const runMs = readNum(saved.runMs);
    if (
      hp === null ||
      hp <= 0 ||
      lane === null ||
      sx === null ||
      tx === null ||
      moveT === null ||
      runMs === null
    ) {
      continue;
    }
    const look = readNum(saved.look);
    const wait = readNum(saved.wait);
    const anim = readNum(saved.anim);
    units.push({
      alive: true,
      hp,
      score: infantry.score,
      lane,
      heading: saved.heading === -1 ? -1 : 1,
      sx,
      tx,
      moveT: Math.min(1, Math.max(0, moveT)),
      runMs: Math.max(1, runMs),
      phase: phaseOf(saved.phase),
      wait: wait === null ? 0 : Math.max(0, wait),
      anim: anim === null ? 0 : Math.max(0, anim),
      look:
        look === null ? 0 : Math.abs(Math.floor(look)) % infantryLooks.length,
      marchL: infantry.edge,
      marchR: 1 - infantry.edge,
      x: 0,
      y: 0,
      w: infantry.width,
      h: infantry.height,
    });
  }
  return { clock, units };
}

function phaseOf(value: unknown): Phase {
  return phases.includes(value as Phase) ? (value as Phase) : 'hold';
}
