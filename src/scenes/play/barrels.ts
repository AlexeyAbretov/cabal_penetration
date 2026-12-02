import Phaser from 'phaser';
import { circleHitsRect, type HitBox } from '../../combat';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import {
  barrel,
  fuelBarrel,
  grenade,
  grenadeBoom,
  palette,
} from '../../constants';
import {
  readNum,
  readRecord,
  type BarrelHit,
  type BarrelRow,
} from '../../keep';
import type { BarrelMark } from '../../types/barrel';
import {
  belowHorizon,
  fieldScale,
  fitScale,
  type FrameLayout,
  type Rect,
} from '../../layout';
import { explosionSheet } from '../../explosionSheet';
import { blit, ensureCanvas } from './blit';
import type { Debris } from './debris';
import { fuelBarrelSheet } from './fuelSheet';
import { JetBurn } from './jetBurn';
import { copyJetSheet, jetSeat, type JetSkin } from './jetSkin';
import { disc, hash, Pix } from './pix';

type KegKind = 'wood' | 'fuel';

type Keg = {
  index: number;
  kind: KegKind;
  rx: number;
  ry: number;
  dx: number;
  horizon: boolean;
  score: number;
  maxHp: number;
  hp: number;
  flash: number;
  whole: boolean;
  shots: number;
  hits: BarrelHit[];
  stub: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  image: Phaser.GameObjects.Image;
  key: string;
  sig: string;
  mask: Uint8Array | null;
  skin: JetSkin | null;
};

type Chip = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: number;
  life: number;
  max: number;
  spin: boolean;
};

type Boom = {
  sprite: Phaser.GameObjects.Sprite;
  life: number;
};

const woods = [palette.wood, palette.woodLite, palette.woodDark] as const;

/**
 * Бочки на поле. Деревянная стоит своим рисунком и колется щепой.
 * Топливная берёт лист своими пикселями: глубина его не уменьшает.
 * Очередь колет, граната снимает сразу.
 * У топлива искры, отверстие на каждое третье попадание и круг взрыва.
 * Сломанная не пропадает: у дерева рваная нижняя половина,
 * у топлива нижние 30%. С обреза идут пламя и дым, как с остова.
 * Холст тот же, низ не прыгает.
 * Пехоту закрывает плотный пиксель, целый и сломанный.
 * Один бонус из списка картинки.
 */
export class Barrels {
  private readonly kegs: Keg[];
  private chips: Chip[] = [];
  private booms: Boom[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly debris: Debris;
  private readonly fire: JetBurn;
  private readonly chipsGfx: Phaser.GameObjects.Graphics;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;

  constructor(
    scene: Phaser.Scene,
    marks: readonly BarrelMark[],
    field: Phaser.GameObjects.Container,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.debris = debris;
    this.onBreak = onBreak;
    this.fire = new JetBurn(scene, 1.2);
    this.chipsGfx = scene.add.graphics().setDepth(3.2);
    this.kegs = marks.map((mark, index) => {
      const fuel = mark.kind === 'fuel';
      const key = fuel ? `fuel-skin-${index}` : `barrel-${index}`;
      const skin = fuel ? copyJetSheet(scene, fuelBarrelSheet.key, key) : null;
      const image = scene.add
        .image(0, 0, fuel ? key : ensureCanvas(scene, key))
        .setOrigin(0.5, 0.5)
        .setDepth(0.4)
        .setVisible(false);
      field.add(image);
      return {
        index,
        kind: fuel ? 'fuel' : 'wood',
        rx: mark.x,
        ry: mark.y,
        dx: mark.dx ?? 0,
        horizon: mark.horizon ?? false,
        score: mark.score ?? (fuel ? fuelBarrel.score : barrel.score),
        maxHp: fuel ? fuelBarrel.hp : barrel.hp,
        hp: fuel ? fuelBarrel.hp : barrel.hp,
        flash: 0,
        whole: true,
        shots: 0,
        hits: [],
        stub: false,
        x: 0,
        y: 0,
        w: 0,
        h: 0,
        image,
        key,
        sig: '',
        mask: skin ? skin.mask : null,
        skin,
      };
    });
  }

  note(): BarrelRow[] {
    return this.kegs.map((keg) => ({
      hp: keg.hp,
      whole: keg.whole,
      hits: keg.hits.map((hit) => ({ ...hit })),
      shots: keg.shots,
    }));
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const keg = this.kegs[index];
      const row = readRecord(item);
      if (!keg || !row) {
        return;
      }
      const hp = readNum(row.hp);
      if (hp !== null) {
        keg.hp = Math.min(keg.maxHp, Math.max(0, hp));
      }
      if (row.whole === false) {
        keg.whole = false;
        keg.hp = 0;
      }
      if (keg.kind !== 'fuel') {
        return;
      }
      keg.hits = readHits(row.hits);
      keg.shots = readShots(row.shots);
      this.replayFuel(keg);
    });
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(delta: number): void {
    for (const keg of this.kegs) {
      keg.flash = Math.max(0, keg.flash - delta);
      if (keg.flash > 0) {
        const tint = keg.kind === 'fuel' ? palette.sparkLite : palette.ink;
        keg.image.setTint(tint);
      } else {
        keg.image.clearTint();
      }
    }
    this.tickChips(delta);
    this.tickBooms(delta);
    this.fire.step(delta);
  }

  /**
   * Дерево бочки. Пустой угол холста пулю не берёт и дальний объект не
   * закрывает.
   */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const keg of this.kegs) {
      if (!keg.whole || keg.w < 1) {
        continue;
      }
      const face = body(keg);
      const solid = keg.mask
        ? (x: number, y: number) => kegOpaque(keg, x, y)
        : () => true;
      out.push(
        shotFace(keg.image, face, solid, (x, y) => {
          this.wound(keg, amount, x, y);
        }),
      );
    }
    return out;
  }

  /**
   * Плотный пиксель бочки закрывает пехоту за собой. Сбитый верх и углы холста
   * — нет.
   */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const keg of this.kegs) {
      if (!keg.mask || keg.w < 1) {
        continue;
      }
      const box = body(keg);
      out.push({
        box,
        sole: box.bottom,
        opaque: (x, y) => kegOpaque(keg, x, y),
      });
    }
    return out;
  }

  /** Разрыв снимает бочку, чьё дерево входит в круг. */
  blast(x: number, y: number): void {
    for (const keg of this.kegs) {
      if (!keg.whole || !kegInCircle(keg, x, y, grenade.blastRadius)) {
        continue;
      }
      this.wound(keg, keg.hp, x, y);
    }
  }

  draw(): void {
    const gfx = this.chipsGfx;
    gfx.clear();
    for (const chip of this.chips) {
      const k = chip.life / chip.max;
      if (k <= 0) {
        continue;
      }
      const alpha = k > 0.4 ? 1 : k / 0.4;
      const spun =
        chip.spin && Math.floor((chip.max - chip.life) / 80) % 2 === 1;
      const w = spun ? chip.h : chip.w;
      const h = spun ? chip.w : chip.h;
      const x = Math.round(chip.x);
      const y = Math.round(chip.y);
      gfx.fillStyle(chip.color, alpha);
      gfx.fillRect(x, y, w, h);
      if (w >= 5 && h >= 2) {
        gfx.fillStyle(palette.woodLite, alpha);
        gfx.fillRect(x, y, w, 1);
      }
    }
    this.fire.draw();
  }

  private place(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    const field = view.field;
    for (const keg of this.kegs) {
      if (keg.kind === 'fuel') {
        this.placeFuel(keg, field);
        continue;
      }
      const ground = keg.horizon
        ? field.y + belowHorizon(keg.ry, field)
        : field.y + keg.ry * field.height;
      let y = ground;
      let scale = fieldScale(y, field) * fitScale(field);
      if (keg.horizon) {
        const stand = Math.max(10, Math.round(barrel.height * scale));
        y = ground - stand / 2;
        scale = fieldScale(y, field) * fitScale(field);
        y = ground - Math.max(10, Math.round(barrel.height * scale)) / 2;
      }
      keg.x = field.x + keg.rx * field.width + keg.dx * scale;
      keg.y = y;
      keg.w = Math.max(8, Math.round(barrel.width * scale));
      keg.h = Math.max(10, Math.round(barrel.height * scale));
      keg.image.setDepth(0.4 + keg.y / 10000);
      this.paint(keg);
    }
  }

  /** Лист 32×40 своими пикселями. Подошва на линии марки. */
  private placeFuel(keg: Keg, field: Rect): void {
    const skin = keg.skin;
    if (!skin) {
      keg.image.setVisible(false);
      return;
    }
    const sole = keg.horizon
      ? field.y + belowHorizon(keg.ry, field)
      : field.y + keg.ry * field.height;
    keg.w = skin.w;
    keg.h = skin.h;
    const foot = inkFoot(skin.mask, skin.w, skin.h);
    keg.x = field.x + keg.rx * field.width + keg.dx;
    keg.y = sole - foot - 1 + keg.h / 2;
    keg.image.setDepth(0.4 + keg.y / 10000);
    keg.image.setDisplaySize(keg.w, keg.h);
    keg.image.setPosition(Math.round(keg.x), Math.round(keg.y));
    keg.image.setVisible(true);
    if (!keg.whole) {
      this.light(keg);
    }
  }

  private wound(keg: Keg, amount: number, x: number, y: number): void {
    if (!keg.whole || amount <= 0) {
      return;
    }
    if (keg.kind === 'fuel') {
      this.woundFuel(keg, amount, x, y);
      return;
    }
    keg.hp -= amount;
    keg.flash = 80;
    if (keg.hp > 0) {
      this.spawn(x, y, 0.55, 0, 4);
      return;
    }
    keg.whole = false;
    const field = this.view?.field;
    const rx = field ? (keg.x - field.x) / Math.max(1, field.width) : keg.rx;
    const ry = field ? (keg.y - field.y) / Math.max(1, field.height) : keg.ry;
    this.onBreak(keg.score, rx, ry);
    this.spawn(keg.x, keg.y - keg.h * 0.28, 1, 2, 8);
    this.spawn(x, y, 0.85, 1, 4);
    this.paint(keg);
  }

  private woundFuel(keg: Keg, amount: number, x: number, y: number): void {
    keg.hp -= amount;
    keg.flash = 80;
    if (keg.hp > 0) {
      keg.shots += 1;
      this.debris.burst(x, y, 'spark', false, 'field');
      if (keg.shots % fuelBarrel.holeEvery === 0) {
        this.bore(keg, x, y);
      }
      return;
    }
    keg.hp = 0;
    keg.whole = false;
    keg.flash = 0;
    keg.image.clearTint();
    this.debris.burst(x, y, 'spark', true, 'field');
    this.stub(keg);
    this.light(keg);
    this.boom(keg);
    const field = this.view?.field;
    const rx = field ? (keg.x - field.x) / Math.max(1, field.width) : keg.rx;
    const ry = field ? (keg.y - field.y) / Math.max(1, field.height) : keg.ry;
    this.onBreak(keg.score, rx, ry);
  }

  private bore(keg: Keg, x: number, y: number): void {
    const skin = keg.skin;
    if (!skin) {
      return;
    }
    const uv = texelOf(keg, x, y);
    if (!uv) {
      return;
    }
    const seat = jetSeat(skin.mask, skin.w, skin.h, uv.u, uv.v);
    if (!seat) {
      return;
    }
    if (keg.hits.length >= 48) {
      return;
    }
    keg.hits.push(seat);
    punchHole(this.scene, skin.key, skin.mask, seat.u, seat.v);
  }

  /** Язык на обрезе оставшейся трети. Повтор сдвигает очаг, не плодит новый. */
  private light(keg: Keg): void {
    const skin = keg.skin;
    if (!skin || keg.w < 1) {
      return;
    }
    const lip = stubLip(skin.mask, skin.w, skin.h);
    const face = body(keg);
    this.fire.light(keg.index, [
      {
        x: face.left + lip.x + 0.5,
        y: face.top + lip.y + 0.5,
      },
    ]);
  }

  /** Нижние 30% листа. Верх стирается, подошва остаётся на месте. */
  private stub(keg: Keg): void {
    if (keg.stub) {
      return;
    }
    const skin = keg.skin;
    if (!skin) {
      return;
    }
    keg.stub = true;
    cutStub(this.scene, skin.key, skin.mask, fuelBarrel.remains);
  }

  private replayFuel(keg: Keg): void {
    const skin = copyJetSheet(this.scene, fuelBarrelSheet.key, keg.key);
    keg.skin = skin;
    keg.mask = skin.mask;
    keg.stub = false;
    keg.image.setTexture(skin.key);
    for (const hit of keg.hits) {
      punchHole(this.scene, skin.key, skin.mask, hit.u, hit.v);
    }
    if (!keg.whole) {
      this.stub(keg);
    }
  }

  private boom(keg: Keg): void {
    const sprite = this.scene.add
      .sprite(keg.x, keg.y, explosionSheet.key, 0)
      .setOrigin(explosionSheet.originX, explosionSheet.originY)
      .setScale(explosionSheet.scale)
      .setDepth(4.4);
    this.booms.push({ sprite, life: 0 });
    if (!this.scene.cache.audio.exists(grenadeBoom.key)) {
      return;
    }
    this.scene.sound.play(grenadeBoom.key);
  }

  private tickBooms(delta: number): void {
    const frameMs = explosionSheet.frameMs;
    const frames = explosionSheet.frames;
    this.booms = this.booms.filter((boom) => {
      boom.life += delta;
      const frame = Math.floor(boom.life / frameMs);
      if (frame >= frames) {
        boom.sprite.destroy();
        return false;
      }
      boom.sprite.setFrame(frame);
      return true;
    });
  }

  private tickChips(delta: number): void {
    const dt = delta / 1000;
    const next: Chip[] = [];
    for (const chip of this.chips) {
      chip.life -= delta;
      if (chip.life <= 0) {
        continue;
      }
      chip.vy += 920 * dt;
      chip.x += chip.vx * dt;
      chip.y += chip.vy * dt;
      next.push(chip);
    }
    this.chips = next;
  }

  private spawn(
    x: number,
    y: number,
    power: number,
    planks: number,
    count: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      this.chips.push(
        chip(
          x,
          y,
          dir * (70 + Math.random() * 140) * power,
          -(80 + Math.random() * 170) * power,
          2 + Math.floor(Math.random() * 3),
          1 + Math.floor(Math.random() * 2),
          woods[Math.floor(Math.random() * woods.length)]!,
          400 + Math.random() * 240,
          true,
        ),
      );
    }
    for (let i = 0; i < planks; i += 1) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      this.chips.push(
        chip(
          x,
          y,
          dir * (40 + Math.random() * 90) * power,
          -(50 + Math.random() * 120) * power,
          6 + Math.floor(Math.random() * 4),
          2,
          palette.wood,
          520 + Math.random() * 200,
          true,
        ),
      );
    }
  }

  private paint(keg: Keg): void {
    if (keg.w < 1 || keg.h < 1) {
      keg.image.setVisible(false);
      keg.sig = '';
      keg.mask = null;
      return;
    }
    const sig = `${keg.w}.${keg.h}.${keg.whole ? 0 : 1}`;
    if (sig === keg.sig && keg.mask) {
      keg.image.setPosition(Math.round(keg.x), Math.round(keg.y));
      return;
    }
    keg.sig = sig;
    const art = paintBarrel(keg.w, keg.h, !keg.whole);
    keg.mask = shade(art);
    blit(this.scene, keg.key, art);
    keg.image.setTexture(keg.key);
    keg.image.setDisplaySize(keg.w, keg.h);
    keg.image.setPosition(Math.round(keg.x), Math.round(keg.y));
    keg.image.setVisible(true);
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
  return { x: (w - 1) / 2, y: Math.floor(h * (1 - fuelBarrel.remains)) };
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

function body(keg: Keg): HitBox {
  const x = Math.round(keg.x);
  const y = Math.round(keg.y);
  return {
    left: x - keg.w / 2,
    right: x + keg.w / 2,
    top: y - keg.h / 2,
    bottom: y + keg.h / 2,
  };
}

function kegOpaque(keg: Keg, x: number, y: number): boolean {
  const mask = keg.mask;
  if (!mask || keg.w < 1) {
    return false;
  }
  const face = body(keg);
  const lx = Math.floor(x - face.left);
  const ly = Math.floor(y - face.top);
  if (lx < 0 || ly < 0 || lx >= keg.w || ly >= keg.h) {
    return false;
  }
  return mask[ly * keg.w + lx] === 1;
}

function kegInCircle(keg: Keg, x: number, y: number, radius: number): boolean {
  const face = body(keg);
  if (!circleHitsRect(x, y, radius, face)) {
    return false;
  }
  const mask = keg.mask;
  if (!mask) {
    return true;
  }
  const r2 = radius * radius;
  for (let ly = 0; ly < keg.h; ly += 1) {
    for (let lx = 0; lx < keg.w; lx += 1) {
      if (mask[ly * keg.w + lx] !== 1) {
        continue;
      }
      const dx = face.left + lx + 0.5 - x;
      const dy = face.top + ly + 0.5 - y;
      if (dx * dx + dy * dy <= r2) {
        return true;
      }
    }
  }
  return false;
}

function texelOf(keg: Keg, x: number, y: number): BarrelHit | null {
  if (keg.w < 1 || keg.h < 1) {
    return null;
  }
  const face = body(keg);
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

function mix(
  data: Uint8ClampedArray,
  i: number,
  color: number,
  t: number,
): void {
  const r = (color >> 16) & 255;
  const g = (color >> 8) & 255;
  const b = color & 255;
  data[i] = Math.round(data[i]! + (r - data[i]!) * t);
  data[i + 1] = Math.round(data[i + 1]! + (g - data[i + 1]!) * t);
  data[i + 2] = Math.round(data[i + 2]! + (b - data[i + 2]!) * t);
}

function oval(
  w: number,
  h: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  plot: (x: number, y: number) => void,
): void {
  if (rx <= 0 || ry <= 0) {
    return;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(h - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) {
        plot(x, y);
      }
    }
  }
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/** Плотный пиксель и его соседи. Угол холста пехоту не закрывает. */
function shade(pix: Pix): Uint8Array {
  const mask = new Uint8Array(pix.w * pix.h);
  const src = pix.data;
  for (let y = 0; y < pix.h; y += 1) {
    for (let x = 0; x < pix.w; x += 1) {
      let solid = false;
      for (let dy = -1; dy <= 1 && !solid; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= pix.h) {
          continue;
        }
        const row = yy * pix.w;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= pix.w) {
            continue;
          }
          if (src[(row + xx) * 4 + 3]! < 128) {
            continue;
          }
          solid = true;
          break;
        }
      }
      if (solid) {
        mask[y * pix.w + x] = 1;
      }
    }
  }
  return mask;
}

function chip(
  x: number,
  y: number,
  vx: number,
  vy: number,
  w: number,
  h: number,
  color: number,
  life: number,
  spin: boolean,
): Chip {
  return {
    x: x - w / 2,
    y: y - h / 2,
    vx,
    vy,
    w,
    h,
    color,
    life,
    max: life,
    spin,
  };
}

/**
 * Целая бочка или её нижняя половина с рваным краем. Холст тот же: низ не
 * прыгает.
 */
function paintBarrel(w: number, h: number, broken: boolean): Pix {
  const pix = new Pix(w, h);
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const rx = Math.max(2, w / 2 - 1);
  const ry = Math.max(3, h / 2 - 1);
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if ((dx * dx) / rx2 + (dy * dy) / ry2 > 1) {
        continue;
      }
      const edge = lipY(x, cy);
      if (broken && y < edge) {
        continue;
      }
      if (broken && y < edge + 2 && hash(x, y) % 4 === 0) {
        continue;
      }
      const stave = Math.floor((x - (cx - rx)) / 3) % 2 === 0;
      let color: number = stave ? palette.wood : palette.woodDark;
      const lowerHoop = Math.abs(dy - ry * 0.15) < 1.2;
      const upperHoop = Math.abs(dy + ry * 0.35) < 1.2;
      if (lowerHoop || (!broken && upperHoop)) {
        color = palette.iron;
      }
      if (dx < -rx * 0.6) {
        color = palette.woodLite;
      }
      if (broken && y <= edge + 1) {
        color = hash(x, y) % 2 === 0 ? palette.woodLite : palette.woodDark;
      }
      pix.px(x, y, color);
    }
  }
  if (!broken) {
    disc(pix, cx, cy - ry * 0.72, rx * 0.72, ry * 0.28, palette.woodDark);
    disc(pix, cx, cy - ry * 0.78, rx * 0.4, ry * 0.12, palette.line);
    pix.px(
      Math.round(cx - rx * 0.2),
      Math.round(cy - ry * 0.86),
      palette.ironLite,
    );
    return pix;
  }
  for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
    if (hash(x, 4) % 3 !== 0) {
      continue;
    }
    const top = lipY(x, cy);
    const n = 1 + (hash(x, 6) % 3);
    for (let k = 1; k <= n; k += 1) {
      pix.px(x, Math.round(top) - k, k === n ? palette.woodLite : palette.wood);
    }
  }
  return pix;
}

/** Верх оставшейся половины. Столбик клёпки то короче, то торчит щепкой. */
function lipY(x: number, cy: number): number {
  const n = hash(Math.round(x), 9);
  let y = cy + ((n % 5) - 2);
  if (n % 5 === 0) {
    y += 2 + (n % 3);
  }
  return y;
}
