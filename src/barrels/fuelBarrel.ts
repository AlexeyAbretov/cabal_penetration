import Phaser from 'phaser';
import { palette } from '../constants';
import { belowHorizon, type Rect } from '../layout';
import type { BarrelMark } from './barrels.types';
import { fuelBarrelSheet } from '../gfx/fuelSheet';
import { hash } from '../gfx/pix';
import { copySkin, mix, oval, solidSeat, type Skin } from '../gfx/skin';
import {
  barrelBlast,
  barrelBox,
  barrelFace,
  barrelShield,
  breakAt,
  readNum,
  readRecord,
  takeLife,
  tickFlash,
  type Barrel,
  type BarrelFx,
  type BarrelHit,
  type BarrelPose,
  type BarrelRow,
} from './barrel';

/**
 * Топливная бочка. Лист своими пикселями: глубина его не уменьшает.
 * Искры, отверстие на каждое третье попадание и круг взрыва.
 * Сломанная оставляет нижние 30%. С обреза идут пламя и дым.
 */
export class FuelBarrel implements Barrel, BarrelPose {
  static readonly hp = 6;
  static readonly score = 500;
  /** Отверстие — каждое такое попадание пули. */
  static readonly holeEvery = 3;
  /** Нижняя доля листа. С обреза идут пламя и дым. */
  static readonly remains = 0.5;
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

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly index: number,
    mark: BarrelMark,
    layer: Phaser.GameObjects.Container,
    private readonly fx: BarrelFx,
  ) {
    this.rx = mark.x;
    this.ry = mark.y;
    this.dx = mark.dx ?? 0;
    this.horizon = mark.horizon ?? false;
    this.score = mark.score ?? FuelBarrel.score;
    this.maxHp = FuelBarrel.hp;
    this.hp = FuelBarrel.hp;
    this.key = `fuel-skin-${index}`;
    this.skin = copySkin(scene, fuelBarrelSheet.key, this.key);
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

  /** Лист 32×40 своими пикселями. Подошва на линии марки. */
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
    if (!this.whole) {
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
      this.shots += 1;
      this.fx.debris.burst(x, y, 'spark', false, 'field');
      if (this.shots % FuelBarrel.holeEvery === 0) {
        this.bore(x, y);
      }
      return;
    }
    this.hp = 0;
    this.whole = false;
    this.flash = 0;
    this.image.clearTint();
    this.fx.debris.burst(x, y, 'spark', true, 'field');
    this.crop();
    this.light();
    this.fx.boom(this.x, this.y);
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

  /** Язык на обрезе оставшейся трети. Повтор сдвигает очаг, не плодит новый. */
  private light(): void {
    const skin = this.skin;
    if (!skin || this.w < 1) {
      return;
    }
    const lip = stubLip(skin.mask, skin.w, skin.h);
    const face = barrelBox(this);
    this.fx.fire.light(this.index, [
      {
        x: face.left + lip.x + 0.5,
        y: face.top + lip.y + 0.5,
      },
    ]);
  }

  /** Нижние 30% листа. Верх стирается, подошва остаётся на месте. */
  private crop(): void {
    if (this.stub) {
      return;
    }
    const skin = this.skin;
    if (!skin) {
      return;
    }
    this.stub = true;
    cutStub(this.scene, skin.key, skin.mask, FuelBarrel.remains);
  }

  private replay(): void {
    const skin = copySkin(this.scene, fuelBarrelSheet.key, this.key);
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
  return { x: (w - 1) / 2, y: Math.floor(h * (1 - FuelBarrel.remains)) };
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
