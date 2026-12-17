import Phaser from 'phaser';
import {
  barrelBlast,
  barrelBox,
  barrelFace,
  barrelShield,
  breakAt,
  takeLife,
  type BarrelPose,
} from '../barrels';
import { clamp01 } from '../clamp';
import { readHits, readNum } from '../fieldSnapshot';
import { blit } from '../gfx/blit';
import { orderByFoot } from '../gfx/fieldOrder';
import { deathBlast } from '../gfx/deathBlast';
import { stampMetalScar } from '../gfx/metalScar';
import { Pix } from '../gfx/pix';
import { solidSeat, type Skin } from '../gfx/skin';
import type { Rect } from '../layout';
import { belowHorizon, fieldScale, fitScale } from '../layout';

/** Сторожевой катер или корабль. Лист смотрит носом вправо. */
export type BoatKind = 'patrol' | 'ship';

/** 0 — как на листе. 180 — зеркало, нос смотрит влево. */
export type BoatYaw = 0 | 180;

/**
 * Катер или корабль на воде. Глубина уменьшает лист.
 * Очередь колет: трещина, вмятина и искры.
 * Четыре гранаты игрока топят.
 * Чужая пуля, ракета и разрыв не берут.
 * Красная точка листа — ватерлиния. Ниже неё корпус под водой
 * и не рисуется. Сама точка не видна.
 * Слом ставит обломок. По корпусу идут разрывы.
 * Садится глубже, верх остаётся над водой.
 * С firm пуля и граната не берут, бонус не роняет. Пехоту закрывает.
 */
export type BoatMark = {
  kind: BoatKind;
  /** Середина, доля ширины поля. */
  x: number;
  /**
   * Ватерлиния, красная точка листа. Ниже корпус под водой.
   * Без horizon: 0 дальний край поля, 1 у дорожки.
   * С horizon: доля опорного поля вниз от горизонта.
   */
  y: number;
  /** Сдвиг середины от x. Пиксели листа, до масштаба глубины. */
  dx?: number;
  /** Подошва от линии горизонта, а не от всего поля. */
  horizon?: boolean;
  /**
   * Пиксели у дорожки. Нет — размер листа.
   * Задана одна сторона — вторая держит пропорцию листа.
   * Глубина уменьшает и заданный размер.
   */
  w?: number;
  /** Пиксели у дорожки. Пара к w. */
  h?: number;
  /**
   * Попаданий очереди игрока до слома. Нет — шестнадцать.
   * Четыре гранаты игрока топят. С firm не действует.
   * Чужая пуля и разрыв не считаются.
   */
  hp?: number;
  /**
   * Не ломается. Пуля и граната не берут, бонус не роняет.
   * Пехоту закрывает.
   */
  firm?: true;
  /** Очки в момент слома. Нет — номинал вида. */
  score?: number;
  /**
   * Разворот на 180. Лист зеркалится: нос смотрит влево.
   * Нет — как нарисован, нос вправо.
   */
  yaw?: BoatYaw;
};

/** Пуля и граната лодку не берут. */
export function firmBoat(mark: BoatMark): boolean {
  return mark.firm === true;
}

/** Точка трещины и вмятины. Доли ширины и высоты листа. */
export type BoatHit = { u: number; v: number };

/** Строка одной лодки. Следы — трещины и вмятины, без дыр. */
export type BoatRow = {
  hp: number;
  whole: boolean;
  /** 0 на плаву, 1 уже под водой. */
  sink: number;
  /** Доли листа. Старая запись без поля — следов нет. */
  hits?: BoatHit[];
};

export type BoatFx = {
  onBreak: (score: number, rx: number, ry: number) => void;
  /** Искра в точке удара. heavy — этот удар топит. */
  spark: (x: number, y: number, heavy: boolean) => void;
  /** Фонтан у ватерлинии, когда обломок начинает тонуть. */
  splash: (x: number, y: number, scale: number) => void;
};

type Phase = 'up' | 'sink' | 'rest';

type Sheet = { readonly key: string; readonly url: string };

const HULL: Record<BoatKind, Sheet> = {
  patrol: { key: 'boat-patrol', url: 'assets/boats/boat-1.png' },
  ship: { key: 'boat-ship', url: 'assets/boats/boat-2.png' },
};

const WRECK: Record<BoatKind, Sheet> = {
  patrol: {
    key: 'boat-patrol-wreck',
    url: 'assets/boats/boat-1-wreck.png',
  },
  ship: {
    key: 'boat-ship-wreck',
    url: 'assets/boats/boat-2-wreck.png',
  },
};

/** Жизней очереди до слома. Четыре гранаты топят. */
const HITS = 16;
/** Сколько гранат игрока топят лодку. */
const BLASTS = 4;
/** Следов на одном листе. Дальше только искры. */
const SCARS = 32;
/** Очки катера, если марка не задала свои. */
const PATROL_SCORE = 2000;
/** Очки корабля, если марка не задала свои. */
const SHIP_SCORE = 5000;
/** Сколько обломок садится глубже ватерлинии. */
const SINK_MS = 1400;
/**
 * Доля высоты над водой, которая уходит под неё.
 * Верх корпуса остаётся.
 */
const SINK_PART = 0.35;
/** Разрывы по корпусу, пока обломок садится. */
const BOOM_COUNT = 6;
const BOOM_GAP = 150;

export function loadBoatSheets(scene: Phaser.Scene): void {
  for (const sheet of [...Object.values(HULL), ...Object.values(WRECK)]) {
    scene.load.image(sheet.key, sheet.url);
  }
}

/** Попадания очереди. Нет поля или мусор — шестнадцать. */
function hitsOf(mark: BoatMark): number {
  const hp = mark.hp;
  if (hp === undefined || !Number.isFinite(hp)) {
    return HITS;
  }
  return Math.max(1, Math.round(hp));
}

/** Сторона кадра. Меньше пикселя не берём. */
function sideOf(value: number | undefined): number | undefined {
  if (value === undefined || !Number.isFinite(value) || value < 1) {
    return undefined;
  }
  return value;
}

/** 180 зеркалит лист. Другое число — как нарисован. */
function mirrorOf(yaw: number | undefined): boolean {
  return yaw === 180;
}

function scoreOf(mark: BoatMark): number {
  if (mark.score !== undefined && Number.isFinite(mark.score)) {
    return Math.max(0, Math.round(mark.score));
  }
  return mark.kind === 'ship' ? SHIP_SCORE : PATROL_SCORE;
}

/**
 * Размер у дорожки. Нет обеих сторон — лист.
 * Одна сторона тянет вторую по пропорции листа.
 */
function boxSize(
  srcW: number,
  srcH: number,
  w: number | undefined,
  h: number | undefined,
): { w: number; h: number } {
  if (w !== undefined && h !== undefined) {
    return { w, h };
  }
  if (w !== undefined && srcW > 0) {
    return { w, h: srcH * (w / srcW) };
  }
  if (h !== undefined && srcH > 0) {
    return { w: srcW * (h / srcH), h };
  }
  return { w: srcW, h: srcH };
}

/**
 * Один катер или корабль. Подошва — красная точка листа.
 * Ниже неё корпус под водой. yaw 180 рисует зеркало,
 * маска попадания совпадает с картинкой.
 * Обломок садится глубже. Верх остаётся, по корпусу идут разрывы.
 */
export class FieldBoat implements BarrelPose {
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  mask: Uint8Array | null = null;
  whole = true;
  readonly image: Phaser.GameObjects.Image;
  private readonly rx: number;
  private readonly ry: number;
  private readonly dx: number;
  private readonly horizon: boolean;
  private readonly score: number;
  private readonly firm: boolean;
  private readonly mirror: boolean;
  private readonly maxHp: number;
  private readonly boxW: number | undefined;
  private readonly boxH: number | undefined;
  private readonly srcKey: string;
  private readonly wreckKey: string;
  private readonly skinKey: string;
  private hp: number;
  private hits: BoatHit[] = [];
  private skin: Skin | null = null;
  private field: Rect | null = null;
  private phase: Phase = 'up';
  private painted: Phase = 'up';
  private paintedW = 0;
  private paintedH = 0;
  private sinkT = 0;
  private sole = 0;
  private depth = 1;
  private standing: Uint8ClampedArray | null = null;
  private standW = 0;
  private standH = 0;
  private lastDrop = -1;
  /** Нижний плотный ряд целого листа. Пока тонет, подошва его держит. */
  private keel = -1;
  /** Первый ряд под красной точкой. Ниже вода, пиксели не видны. */
  private waterRow = -1;
  private booms = 0;
  private boomLeft = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    index: number,
    mark: BoatMark,
    layer: Phaser.GameObjects.Container,
    private readonly fx: BoatFx,
  ) {
    const hull = HULL[mark.kind];
    const wreck = WRECK[mark.kind];
    this.rx = mark.x;
    this.ry = mark.y;
    this.dx = mark.dx ?? 0;
    this.horizon = mark.horizon ?? false;
    this.score = scoreOf(mark);
    this.firm = firmBoat(mark);
    this.mirror = mirrorOf(mark.yaw);
    this.maxHp = hitsOf(mark);
    this.boxW = sideOf(mark.w);
    this.boxH = sideOf(mark.h);
    this.hp = this.maxHp;
    this.srcKey = hull.key;
    this.wreckKey = wreck.key;
    this.skinKey = `field-boat-${index}`;
    this.image = scene.add
      .image(0, 0, hull.key)
      .setOrigin(0.5, 0.5)
      .setDepth(0.4)
      .setVisible(false);
    layer.add(this.image);
  }

  note(): BoatRow {
    return {
      hp: this.hp,
      whole: this.whole,
      sink: this.sinkShare(),
      hits: this.hits.map((hit) => ({ u: hit.u, v: hit.v })),
    };
  }

  recall(row: Record<string, unknown>): void {
    if (this.firm) {
      this.hp = this.maxHp;
      this.whole = true;
      this.hits = [];
      this.phase = 'up';
      this.sinkT = 0;
      this.booms = 0;
      this.boomLeft = 0;
    } else {
      const life = takeLife(row, this.hp, this.maxHp, this.whole);
      this.hp = life.hp;
      this.whole = life.whole;
      this.hits = readHits(row.hits, SCARS, (_row, hit) => hit);
      this.readSink(row);
    }
    this.standing = null;
    this.paintedW = 0;
    this.lastDrop = -1;
    this.keel = -1;
    if (this.field) {
      this.place(this.field);
    }
  }

  /** Лист с учётом глубины. Подошва на ватерлинии. */
  place(field: Rect): void {
    this.field = field;
    const srcKey = this.phase === 'up' ? this.srcKey : this.wreckKey;
    if (!this.scene.textures.exists(srcKey)) {
      this.image.setVisible(false);
      return;
    }
    const sole = this.horizon
      ? field.y + belowHorizon(this.ry, field)
      : field.y + this.ry * field.height;
    const source = this.scene.textures.get(srcKey).getSourceImage() as {
      width: number;
      height: number;
    };
    const depth = fieldScale(sole, field) * fitScale(field);
    const box = boxSize(source.width, source.height, this.boxW, this.boxH);
    const dw = Math.max(8, Math.round(box.w * depth));
    const dh = Math.max(8, Math.round(box.h * depth));
    const mode: Phase = this.phase === 'up' ? 'up' : 'sink';
    if (
      !this.skin ||
      this.paintedW !== dw ||
      this.paintedH !== dh ||
      this.painted !== mode
    ) {
      if (mode === 'up') {
        this.paintHull(dw, dh);
      } else {
        this.paintWreck(dw, dh);
      }
      this.painted = mode;
      this.paintedW = dw;
      this.paintedH = dh;
      this.image.setTexture(this.skinKey);
    }
    this.sole = sole;
    this.depth = depth;
    this.seat(dw, source.width, field, depth);
  }

  step(delta: number): void {
    if (this.phase !== 'sink') {
      return;
    }
    this.sinkT += delta;
    if (this.standing) {
      this.applySink(this.dropNow());
    }
    this.stepBooms(delta);
    if (this.sinkT < SINK_MS) {
      return;
    }
    this.phase = 'rest';
    this.sinkT = SINK_MS;
  }

  face(damage: number): ReturnType<typeof barrelFace> {
    if (this.firm || !this.whole) {
      return null;
    }
    return barrelFace(this, damage, (amount, x, y) => {
      this.wound(amount, x, y);
    });
  }

  /**
   * Плотный пиксель закрывает того, чьи ноги дальше
   * ватерлинии. Низ холста под красной точкой пуст
   * и подошвой не считается.
   */
  shield(): ReturnType<typeof barrelShield> {
    if (!this.image.visible) {
      return null;
    }
    const cover = barrelShield(this);
    if (!cover) {
      return null;
    }
    return { ...cover, sole: this.sole };
  }

  blast(x: number, y: number): void {
    if (this.firm || !this.whole) {
      return;
    }
    barrelBlast(this, this.grenadeHit(), x, y, (amount, px, py) => {
      this.wound(amount, px, py);
    });
  }

  /** Доля жизни на одну гранату. Четыре разрыва топят. */
  private grenadeHit(): number {
    return Math.max(1, Math.ceil(this.maxHp / BLASTS));
  }

  private wound(amount: number, x: number, y: number): void {
    if (this.firm || !this.whole || amount <= 0) {
      return;
    }
    this.hp -= amount;
    const killing = this.hp <= 0;
    if (killing) {
      this.hp = 0;
    }
    this.fx.spark(x, y, killing);
    if (!killing) {
      this.markHit(x, y);
      return;
    }
    this.whole = false;
    this.burst();
  }

  /** Трещина и вмятина в точку удара. Искры с того же места. */
  private markHit(x: number, y: number): void {
    const skin = this.skin;
    if (!skin || this.hits.length >= SCARS) {
      return;
    }
    const uv = texelOf(this, x, y);
    if (!uv) {
      return;
    }
    const seat = solidSeat(skin.mask, skin.w, skin.h, uv.u, uv.v);
    if (!seat) {
      return;
    }
    const index = this.hits.length;
    this.hits.push(seat);
    stampMetalScar(this.scene, skin.key, seat.u, seat.v, index);
  }

  /** Те же следы после смены размера листа. */
  private paintScars(): void {
    const skin = this.skin;
    if (!skin) {
      return;
    }
    for (let i = 0; i < this.hits.length; i += 1) {
      const hit = this.hits[i];
      if (!hit) {
        continue;
      }
      stampMetalScar(this.scene, skin.key, hit.u, hit.v, i);
    }
  }

  /** Обломок садится. Очки — в этот момент. Фонтан у ватерлинии. */
  private burst(): void {
    this.phase = 'sink';
    this.sinkT = 0;
    this.standing = null;
    this.lastDrop = -1;
    this.booms = 0;
    this.boomLeft = 0;
    if (this.paintedW > 0 && this.paintedH > 0) {
      this.paintWreck(this.paintedW, this.paintedH);
      this.painted = 'sink';
      this.image.setTexture(this.skinKey);
    }
    const at = breakAt(this.x, this.y, this.rx, this.ry, this.field);
    this.fx.onBreak(this.score, at.rx, at.ry);
    this.fx.splash(this.x, this.sole, Math.max(0.35, this.depth));
    this.pop();
    this.booms = 1;
    this.boomLeft = BOOM_GAP;
  }

  /** Следующий разрыв по корпусу, с паузой. */
  private stepBooms(delta: number): void {
    if (this.booms >= BOOM_COUNT) {
      return;
    }
    this.boomLeft -= delta;
    if (this.boomLeft > 0) {
      return;
    }
    this.pop();
    this.booms += 1;
    this.boomLeft = BOOM_GAP;
  }

  /**
   * Два клуба на плотном корпусе над водой.
   * Шесть залпов идут от одного края к другому.
   */
  private pop(): void {
    const spots = this.hullSpots();
    const first = spots[this.spotAt(spots.length)];
    if (!first) {
      return;
    }
    const next = Math.min(
      spots.length - 1,
      this.spotAt(spots.length) + Math.max(1, Math.floor(spots.length / 10)),
    );
    const second = spots[next] ?? first;
    deathBlast(this.scene, first, second, Math.max(0.55, this.depth), 1.35);
  }

  private spotAt(count: number): number {
    if (count < 1) {
      return 0;
    }
    const i = Math.floor(((this.booms + 0.5) * count) / BOOM_COUNT);
    return Math.min(count - 1, Math.max(0, i));
  }

  /** Плотные пиксели над водой, слева направо. */
  private hullSpots(): { x: number; y: number }[] {
    const skin = this.skin;
    if (!skin) {
      return [];
    }
    const face = barrelBox(this);
    const limit =
      this.waterRow > 0 && this.waterRow < skin.h ? this.waterRow : skin.h;
    const step = Math.max(3, Math.round(Math.min(skin.w, skin.h) / 10));
    const out: { x: number; y: number }[] = [];
    for (let y = 0; y < limit; y += step) {
      for (let x = 0; x < skin.w; x += step) {
        if (skin.mask[y * skin.w + x] !== 1) {
          continue;
        }
        out.push({ x: face.left + x + 0.5, y: face.top + y + 0.5 });
      }
    }
    out.sort((a, b) => a.x - b.x);
    return out;
  }

  private paintHull(dw: number, dh: number): void {
    const painted = paintBox(
      this.scene,
      this.srcKey,
      this.skinKey,
      dw,
      dh,
      this.mirror,
      this.srcKey,
    );
    this.skin = painted.skin;
    this.waterRow = painted.waterRow;
    this.mask = this.skin.mask;
    this.noteKeel();
    this.paintScars();
  }

  private paintWreck(dw: number, dh: number): void {
    const painted = paintBox(
      this.scene,
      this.wreckKey,
      this.skinKey,
      dw,
      dh,
      this.mirror,
      this.srcKey,
    );
    this.skin = painted.skin;
    this.waterRow = painted.waterRow;
    this.mask = this.skin.mask;
    this.noteKeel();
    this.holdStanding();
    this.applySink(this.dropNow());
  }

  /** Нижний плотный ряд до сдвига. Ватерлиния от него не прыгает. */
  private noteKeel(): void {
    const skin = this.skin;
    if (!skin) {
      return;
    }
    this.keel = inkFoot(skin.mask, skin.w, skin.h);
  }

  /** Снимок обломка до сдвига под воду. */
  private holdStanding(): void {
    const skin = this.skin;
    if (!skin) {
      return;
    }
    const tex = this.scene.textures.get(
      skin.key,
    ) as Phaser.Textures.CanvasTexture;
    const w = tex.width;
    const h = tex.height;
    const data = tex.context.getImageData(0, 0, w, h).data;
    this.standing = new Uint8ClampedArray(data);
    this.standW = w;
    this.standH = h;
    this.lastDrop = -1;
  }

  private dropNow(): number {
    const t = Math.min(1, this.sinkT / SINK_MS);
    const above =
      this.waterRow > 0 && this.waterRow < this.standH
        ? this.waterRow
        : this.standH;
    const maxDrop = Math.max(1, Math.round(above * SINK_PART));
    return Math.round(ease(t) * maxDrop);
  }

  /** Сдвигает обломок вниз. Низ уходит за ватерлинию. */
  private applySink(drop: number): void {
    const src = this.standing;
    if (!src || this.standW < 1 || this.standH < 1) {
      return;
    }
    const shift = Math.max(0, Math.min(this.standH, drop));
    if (shift === this.lastDrop) {
      return;
    }
    const pix = new Pix(this.standW, this.standH);
    const row = this.standW * 4;
    for (let y = 0; y < this.standH - shift; y += 1) {
      const from = y * row;
      pix.data.set(src.subarray(from, from + row), (y + shift) * row);
    }
    if (this.waterRow >= 0 && this.waterRow < this.standH) {
      for (let y = this.waterRow; y < this.standH; y += 1) {
        pix.data.fill(0, y * row, (y + 1) * row);
      }
    }
    blit(this.scene, this.skinKey, pix);
    this.skin = readSkin(this.scene, this.skinKey);
    this.mask = this.skin.mask;
    this.w = this.skin.w;
    this.h = this.skin.h;
    this.image.setTexture(this.skinKey);
    this.image.setDisplaySize(this.w, this.h);
    this.lastDrop = shift;
  }

  /**
   * Низ листа на ватерлинии. Пока тонет, подошва не прыгает
   * за ушедшими пикселями: вода закрывает низ.
   */
  private seat(dw: number, srcW: number, field: Rect, depth: number): void {
    const skin = this.skin;
    if (!skin) {
      this.image.setVisible(false);
      return;
    }
    const foot =
      this.keel >= 0 ? this.keel : inkFoot(skin.mask, skin.w, skin.h);
    this.w = skin.w;
    this.h = skin.h;
    this.mask = skin.mask;
    const fit = srcW > 0 ? dw / srcW : depth;
    this.x = field.x + this.rx * field.width + this.dx * fit;
    this.y = this.sole - foot - 1 + this.h / 2;
    this.image.setDepth(0.4 + this.sole / 10000);
    orderByFoot(this.image, this.sole);
    this.image.setDisplaySize(this.w, this.h);
    this.image.setPosition(Math.round(this.x), Math.round(this.y));
    this.image.setVisible(true);
  }

  private readSink(row: Record<string, unknown>): void {
    if (this.whole) {
      this.phase = 'up';
      this.sinkT = 0;
      return;
    }
    const sunk = readNum(row.sink);
    const frac = sunk === null ? 1 : clamp01(sunk);
    if (frac >= 1) {
      this.phase = 'rest';
      this.sinkT = SINK_MS;
      this.booms = BOOM_COUNT;
      return;
    }
    this.phase = 'sink';
    this.sinkT = frac * SINK_MS;
    this.booms = Math.min(BOOM_COUNT, Math.round(frac * BOOM_COUNT));
    this.boomLeft = BOOM_GAP;
  }

  private sinkShare(): number {
    if (this.phase === 'rest') {
      return 1;
    }
    if (this.phase === 'sink') {
      return clamp01(this.sinkT / SINK_MS);
    }
    return 0;
  }
}

function ease(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

type WaterMark = { y: number; h: number };

const waterMarks = new Map<string, WaterMark>();

/** Красная точка на листе. Нет точки — корпус не прячем. */
function hullLine(scene: Phaser.Scene, key: string): WaterMark {
  const cached = waterMarks.get(key);
  if (cached) {
    return cached;
  }
  const found = scanWaterMark(scene, key);
  waterMarks.set(key, found);
  return found;
}

function scanWaterMark(scene: Phaser.Scene, key: string): WaterMark {
  if (!scene.textures.exists(key)) {
    return { y: -1, h: 1 };
  }
  const source = scene.textures
    .get(key)
    .getSourceImage() as CanvasImageSource & {
    width: number;
    height: number;
  };
  const w = source.width;
  const h = source.height;
  if (w < 1 || h < 1) {
    return { y: -1, h: 1 };
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { y: -1, h };
  }
  ctx.drawImage(source, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (isMark(data, (y * w + x) * 4)) {
        return { y, h };
      }
    }
  }
  return { y: -1, h };
}

/** Первый ряд кадра, который уже ниже красной точки. */
function hiddenFrom(
  dh: number,
  srcH: number,
  clipY: number,
  clipH: number,
): number {
  if (clipY < 0 || dh < 1 || srcH < 1 || clipH < 1) {
    return dh;
  }
  const limit = ((clipY + 1) * srcH) / clipH;
  for (let y = 0; y < dh; y += 1) {
    const srcY = ((y + 0.5) * srcH) / dh;
    if (srcY >= limit) {
      return y;
    }
  }
  return dh;
}

/** Стирает красную точку и всё, что ниже ватерлинии. */
function submerge(
  ctx: CanvasRenderingContext2D,
  dw: number,
  dh: number,
  waterRow: number,
): void {
  const image = ctx.getImageData(0, 0, dw, dh);
  const data = image.data;
  for (let y = 0; y < dh; y += 1) {
    const under = y >= waterRow;
    for (let x = 0; x < dw; x += 1) {
      const i = (y * dw + x) * 4;
      if (under || isMark(data, i)) {
        data[i + 3] = 0;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}

function isMark(data: Uint8ClampedArray, i: number): boolean {
  const r = data[i] ?? 0;
  const g = data[i + 1] ?? 0;
  const b = data[i + 2] ?? 0;
  const a = data[i + 3] ?? 0;
  return a > 20 && r > 160 && g < 90 && b < 90 && r > g + 60 && r > b + 60;
}

function paintBox(
  scene: Phaser.Scene,
  srcKey: string,
  destKey: string,
  dw: number,
  dh: number,
  mirror: boolean,
  lineKey: string,
): { skin: Skin; waterRow: number } {
  const source = scene.textures
    .get(srcKey)
    .getSourceImage() as CanvasImageSource & {
    width: number;
    height: number;
  };
  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('лодка не нарисована');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, dw, dh);
  if (mirror) {
    ctx.translate(dw, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, dw, dh);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const line = hullLine(scene, lineKey);
  const waterRow = hiddenFrom(dh, source.height, line.y, line.h);
  submerge(ctx, dw, dh, waterRow);
  if (scene.textures.exists(destKey)) {
    scene.textures.remove(destKey);
  }
  const added = scene.textures.addCanvas(destKey, canvas);
  if (!added) {
    throw new Error('лодка не нарисована');
  }
  added.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return { skin: readSkin(scene, destKey), waterRow };
}

function readSkin(scene: Phaser.Scene, key: string): Skin {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const w = tex.width;
  const h = tex.height;
  const data = tex.context.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i += 1) {
    mask[i] = data[i * 4 + 3]! > 20 ? 1 : 0;
  }
  return { key, w, h, mask };
}

/** Доля листа в точке удара. Крест за холстом садится на кромку. */
function texelOf(
  box: BarrelPose,
  x: number,
  y: number,
): { u: number; v: number } | null {
  if (box.w < 1 || box.h < 1) {
    return null;
  }
  const face = barrelBox(box);
  return {
    u: clamp01((x - face.left) / box.w),
    v: clamp01((y - face.top) / box.h),
  };
}

/** Нижний плотный ряд листа. Подошва садится на него. */
function inkFoot(mask: Uint8Array, w: number, h: number): number {
  for (let y = h - 1; y >= 0; y -= 1) {
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      if (mask[row + x] === 1) {
        return y;
      }
    }
  }
  return h - 1;
}
