import { tank, tankShell, tracked, volley } from './constants';
import { volleyFlightBullet } from './volleyFlightBullet';
import { btrFire, btrWalk, btrWreck } from './btrSheet';
import {
  tankBurst,
  tankFire,
  tankShellImage,
  tankWalk,
  tankWreck,
} from './tankSheet';

export type ArmorKind = 'tank' | 'btr';

export type ArmorShot = {
  burst: number;
  gapMs: number;
  speed: number;
  minTravelMs: number;
  heavy: boolean;
  shellKey: string;
  shellScale: number;
  casing: 'rifle' | 'shell';
  /** Масштаб гильзы у казённика, до casingFit в коде. */
  casingScale: number;
  /** Тяжесть дуги и время в воздухе. */
  casingHeft: number;
};

export type ArmorVehicleSpec = {
  kind: ArmorKind;
  hp: number;
  score: number;
  speed: number;
  shotSpan: number;
  frame: number;
  sole: number;
  muzzle: { x: number; y: number };
  breech: { x: number; y: number };
  exhaust: { x: number; y: number };
  animMs: number;
  holdMs: number;
  wreckMs: number;
  flashMs: number;
  walk: readonly { key: string; url: string }[];
  fire: { key: string; url: string };
  wreck: { key: string; url: string };
  shot: ArmorShot;
  wreckFlames: readonly { x: number; y: number }[];
  deathNose: { x: number; y: number };
  deathBody: { x: number; y: number };
  burstAnim: typeof tankBurst | null;
  /** Пиксели метки дула на кадре выстрела — в прозрачность. */
  muzzleMarker: { r: number; g: number; b: number; slack: number } | null;
  /** Лист нарисован носом влево — в игре кладётся вправо. */
  facesLeft: boolean;
  /** Масштаб на поле относительно клетки frame, без сглаживания. */
  displayScale: number;
};

/** Живых машин на сцене: танк и БТР в одном лимите, как tracked.cap. */
export const armorCap = 2 as const;

const tankFlames = [
  { x: 78, y: 44 },
  { x: 62, y: 36 },
  { x: 36, y: 44 },
] as const;

const btrFlames = [
  { x: 55, y: 58 },
  { x: 73, y: 50 },
  { x: 97, y: 56 },
] as const;

export const armorSpecs: Record<ArmorKind, ArmorVehicleSpec> = {
  tank: {
    kind: 'tank',
    hp: tracked.hp,
    score: tracked.score,
    speed: tracked.speed,
    shotSpan: tracked.shotSpan,
    frame: tracked.frame,
    sole: tracked.sole,
    muzzle: tracked.muzzle,
    breech: tracked.breech,
    exhaust: tracked.exhaust,
    animMs: tracked.animMs,
    holdMs: tracked.holdMs,
    wreckMs: tracked.wreckMs,
    flashMs: tracked.flashMs,
    walk: tankWalk,
    fire: tankFire,
    wreck: tankWreck,
    shot: {
      burst: 1,
      gapMs: 0,
      speed: tankShell.speed,
      minTravelMs: tankShell.minTravelMs,
      heavy: true,
      shellKey: tankShellImage.key,
      shellScale: 0.5,
      /** rifle — латунь автомата; shell в игре — только дробовик. */
      casing: 'rifle',
      casingScale: 1.5,
      casingHeft: 3,
    },
    wreckFlames: tankFlames,
    deathNose: { x: 104, y: 40 },
    deathBody: { x: 62, y: 46 },
    burstAnim: tankBurst,
    muzzleMarker: null,
    facesLeft: false,
    displayScale: 1,
  },
  btr: {
    kind: 'btr',
    hp: 42,
    score: tank.score,
    speed: 0.1,
    shotSpan: tracked.shotSpan,
    frame: 128,
    sole: 99,
    /** После зеркала листа: дуло с метки (65, 37) на исходнике. */
    muzzle: { x: 62, y: 37 },
    breech: { x: 52, y: 36 },
    /** Корма при носе вправо: труба на левом борту кадра. */
    exhaust: { x: 28, y: 54 },
    animMs: 85,
    holdMs: tracked.holdMs,
    wreckMs: tracked.wreckMs,
    flashMs: tracked.flashMs,
    walk: btrWalk,
    fire: btrFire,
    wreck: btrWreck,
    shot: {
      burst: 3,
      gapMs: 320,
      speed: volley.speed,
      minTravelMs: volley.minTravelMs,
      heavy: false,
      shellKey: volleyFlightBullet.key,
      shellScale: 1,
      casing: 'rifle',
      casingScale: 0.75,
      casingHeft: 1,
    },
    wreckFlames: btrFlames,
    deathNose: { x: 29, y: 52 },
    deathBody: { x: 69, y: 58 },
    burstAnim: null,
    muzzleMarker: { r: 165, g: 10, b: 10, slack: 28 },
    facesLeft: true,
    /** Выше танка по листу — на поле ближе к гусеничному. */
    displayScale: 0.65,
  },
};
