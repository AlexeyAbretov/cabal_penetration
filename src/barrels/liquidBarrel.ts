import Phaser from 'phaser';
import { palette } from '../palette';
import { belowHorizon, type Rect } from '../layout';
import type { BarrelMark } from './barrels.types';
import { hash } from '../gfx/pix';
import { copySkin, mix, oval, solidSeat, type Skin } from '../gfx/skin';
import { readNum, readRecord } from '../fieldSnapshot';
import {
  barrelBlast,
  barrelBox,
  barrelFace,
  barrelShield,
  breakAt,
  takeLife,
  tickFlash,
  type Barrel,
  type BarrelFx,
  type BarrelHit,
  type BarrelPose,
  type BarrelRow,
} from './barrel';

/**
 * Лист бочки. Глубина его не уменьшает.
 * burn — отверстия, обрез, огонь и взрыв.
 * shatter — верх летит кусками, нижняя доля остаётся.
 */
export type BarrelSheet = {
  readonly key: string;
  readonly url: string;
};

export type LiquidTune = {
  sheet: string;
  prefix: string;
  hp: number;
  score: number;
  end: 'burn' | 'shatter';
  /** Отверстие — каждое такое попадание пули. Только burn. */
  holeEvery?: number;
  /** Нижняя доля листа. У burn с обреза идёт огонь. */
  remains?: number;
};

/**
 * Бочка с листом. Глубина его не уменьшает.
 * burn — искры, отверстия, нижняя доля, огонь и взрыв.
 * shatter — верх летит кусками, нижняя доля остаётся.
 */
export class LiquidBarrel implements Barrel, BarrelPose {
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
  private readonly maxHp: number;
  private readonly key: string;
  private hp: number;
  private flash = 0;
  private shots = 0;
  private hits: BarrelHit[] = [];
  private stub = false;
  private skin: Skin | null;
  private readonly tune: LiquidTune;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly index: number,
    mark: BarrelMark,
    layer: Phaser.GameObjects.Container,
    private readonly fx: BarrelFx,
    tune: LiquidTune,
  ) {
    this.tune = tune;
    this.rx = mark.x;
    this.ry = mark.y;
    this.dx = mark.dx ?? 0;
    this.horizon = mark.horizon ?? false;
    this.score = mark.score ?? tune.score;
    this.maxHp = tune.hp;
    this.hp = tune.hp;
    this.key = `${tune.prefix}-${index}`;
    this.skin = copySkin(scene, tune.sheet, this.key);
    this.mask = this.skin.mask;
    this.image = scene.add
      .image(0, 0, this.key)
      .setOrigin(0.5, 0.5)
      .setDepth(0.4)
      .setVisible(false);
    layer.add(this.image);
  }

  note(): BarrelRow {
    return {
      hp: this.hp,
      whole: this.whole,
      hits: this.hits.map((hit) => ({ ...hit })),
      shots: this.shots,
    };
  }

  recall(row: Record<string, unknown>): void {
    const life = takeLife(row, this.hp, this.maxHp, this.whole);
    this.hp = life.hp;
    this.whole = life.whole;
    this.hits = readHits(row.hits);
    this.shots = readShots(row.shots);
    this.replay();
  }

  /** Лист своими пикселями. Подошва на линии марки. */
  place(field: Rect): void {
    const skin = this.skin;
    if (!skin) {
      this.image.setVisible(false);
      return;
    }
    const sole = this.horizon
      ? field.y + belowHorizon(this.ry, field)
      : field.y + this.ry * field.height;
    this.w = skin.w;
    this.h = skin.h;
    const foot = inkFoot(skin.mask, skin.w, skin.h);
    this.x = field.x + this.rx * field.width + this.dx;
    this.y = sole - foot - 1 + this.h / 2;
    this.image.setDepth(0.4 + this.y / 10000);
    this.image.setDisplaySize(this.w, this.h);
    this.image.setPosition(Math.round(this.x), Math.round(this.y));
    this.image.setVisible(true);
    if (!this.whole && this.tune.end !== 'shatter') {
      this.light();
    }
  }

  step(delta: number): void {
    this.flash = tickFlash(this.image, this.flash, delta, palette.sparkLite);
  }

  face(damage: number): ReturnType<Barrel['face']> {
    return barrelFace(this, damage, (amount, x, y) => {
      this.wound(amount, x, y);
    });
  }

  shield(): ReturnType<Barrel['shield']> {
    return barrelShield(this);
  }

  blast(x: number, y: number): void {
    barrelBlast(this, this.hp, x, y, (amount, px, py) => {
      this.wound(amount, px, py);
    });
  }

  private wound(amount: number, x: number, y: number): void {
    if (!this.whole || amount <= 0) {
      return;
    }
    this.hp -= amount;
    this.flash = 80;
    if (this.hp > 0) {
      if (this.tune.end === 'shatter') {
        return;
      }
      this.shots += 1;
      this.fx.debris.burst(x, y, 'spark', false, 'field');
      const every = this.tune.holeEvery ?? 0;
      if (every > 0 && this.shots % every === 0) {
        this.bore(x, y);
      }
      return;
    }
    this.hp = 0;
    this.whole = false;
    this.flash = 0;
    this.image.clearTint();
    if (this.tune.end === 'shatter') {
      this.burst();
      return;
    }
    this.fx.debris.burst(x, y, 'spark', true, 'field');
    this.crop();
    this.light();
    this.fx.boom(this.x, this.y);
    const at = breakAt(this.x, this.y, this.rx, this.ry, this.fx.field());
    this.fx.onBreak(this.score, at.rx, at.ry);
  }

  /**
   * Верх летит кусками. Нижняя доля остаётся на том же холсте,
   * подошва не прыгает. Очки — в момент слома.
   */
  private burst(): void {
    const skin = this.skin;
    const remains = this.tune.remains ?? 0.35;
    if (skin) {
      const face = barrelBox(this);
      this.fx.shatter(skin.key, face.left, face.top, skin.w, skin.h, remains);
    }
    this.crop();
    const at = breakAt(this.x, this.y, this.rx, this.ry, this.fx.field());
    this.fx.onBreak(this.score, at.rx, at.ry);
  }

  private bore(x: number, y: number): void {
    const skin = this.skin;
    if (!skin) {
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
    if (this.hits.length >= 48) {
      return;
    }
    this.hits.push(seat);
    punchHole(this.scene, skin.key, skin.mask, seat.u, seat.v);
  }

  /**
   * Язык на обрезе оставшейся половины.
   * Повтор сдвигает очаг, не плодит новый.
   */
  private light(): void {
    const skin = this.skin;
    if (!skin || this.w < 1) {
      return;
    }
    const lip = stubLip(skin.mask, skin.w, skin.h, this.tune.remains ?? 0.5);
    const face = barrelBox(this);
    this.fx.fire.light(this.index, [
      {
        x: face.left + lip.x + 0.5,
        y: face.top + lip.y + 0.5,
      },
    ]);
  }

  /** Нижняя доля листа. Верх стирается, подошва остаётся на месте. */
  private crop(): void {
    if (this.stub) {
      return;
    }
    const skin = this.skin;
    if (!skin) {
      return;
    }
    this.stub = true;
    cutStub(this.scene, skin.key, skin.mask, this.tune.remains ?? 0.5);
  }

  private replay(): void {
    const skin = copySkin(this.scene, this.tune.sheet, this.key);
    this.skin = skin;
    this.mask = skin.mask;
    this.stub = false;
    this.image.setTexture(skin.key);
    for (const hit of this.hits) {
      punchHole(this.scene, skin.key, skin.mask, hit.u, hit.v);
    }
    if (!this.whole) {
      this.crop();
    }
  }
}

/** Середина верхнего плотного ряда. Туда садится язык пламени. */
function stubLip(
  mask: Uint8Array,
  w: number,
  h: number,
  remains: number,
): { x: number; y: number } {
  const x0 = Math.floor(w * 0.3);
  const x1 = Math.ceil(w * 0.7);
  for (let y = 0; y < h; y += 1) {
    let left = -1;
    let right = -1;
    const row = y * w;
    for (let x = x0; x < x1; x += 1) {
      if (mask[row + x] !== 1) {
        continue;
      }
      if (left < 0) {
        left = x;
      }
      right = x;
    }
    if (left < 0) {
      continue;
    }
    return { x: (left + right) / 2, y };
  }
  return { x: (w - 1) / 2, y: Math.floor(h * (1 - remains)) };
}

/** Нижний плотный ряд листа. Подошва садится на него, поле кадра не висит. */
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

function texelOf(keg: BarrelPose, x: number, y: number): BarrelHit | null {
  if (keg.w < 1 || keg.h < 1) {
    return null;
  }
  const face = barrelBox(keg);
  return {
    u: clamp01((x - face.left) / keg.w),
    v: clamp01((y - face.top) / keg.h),
  };
}

function readShots(value: unknown): number {
  const n = readNum(value);
  if (n === null || n < 0) {
    return 0;
  }
  return Math.floor(n);
}

function readHits(value: unknown): BarrelHit[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: BarrelHit[] = [];
  for (const item of value) {
    const row = readRecord(item);
    if (!row) {
      continue;
    }
    const u = readNum(row.u);
    const v = readNum(row.v);
    if (u === null || v === null) {
      continue;
    }
    if (u < 0 || u > 1 || v < 0 || v > 1) {
      continue;
    }
    out.push({ u, v });
    if (out.length >= 48) {
      break;
    }
  }
  return out;
}

/** Кромка темнит металл. Середина отверстия сквозная. */
function punchHole(
  scene: Phaser.Scene,
  key: string,
  mask: Uint8Array,
  u: number,
  v: number,
): void {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const w = tex.width;
  const h = tex.height;
  const ctx = tex.context;
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  const cx = u * w;
  const cy = v * h;
  oval(w, h, cx, cy, 2.6, 2, (x, y) => {
    const i = (y * w + x) * 4;
    if (data[i + 3]! < 20) {
      return;
    }
    mix(data, i, palette.line, 0.72);
  });
  oval(w, h, cx, cy, 1.25, 1.05, (x, y) => {
    const i = (y * w + x) * 4;
    if (data[i + 3]! < 20) {
      return;
    }
    data[i + 3] = 0;
    mask[y * w + x] = 0;
  });
  ctx.putImageData(image, 0, 0);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/** Оставляет нижнюю долю. Рваный край, подошва на том же пикселе. */
function cutStub(
  scene: Phaser.Scene,
  key: string,
  mask: Uint8Array,
  remains: number,
): void {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const w = tex.width;
  const h = tex.height;
  const ctx = tex.context;
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  const base = Math.round(h * (1 - remains));
  for (let x = 0; x < w; x += 1) {
    const jag = (hash(x, 11) % 5) - 2;
    const tooth = hash(x, 4) % 6 === 0 ? 1 + (hash(x, 5) % 2) : 0;
    const lip = base + jag;
    for (let y = 0; y < h; y += 1) {
      const i = (y * w + x) * 4;
      if (y < lip - tooth) {
        data[i + 3] = 0;
        mask[y * w + x] = 0;
        continue;
      }
      if (data[i + 3]! < 20) {
        mask[y * w + x] = 0;
        continue;
      }
      if (y <= lip) {
        mix(data, i, palette.line, 0.55);
      }
      mask[y * w + x] = 1;
    }
  }
  ctx.putImageData(image, 0, 0);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}
