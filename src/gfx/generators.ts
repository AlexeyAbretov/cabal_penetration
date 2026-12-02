import Phaser from 'phaser';
import { circleHitsRect, type HitBox } from '../combat';
import { shotFace, type Cover, type ShotFace } from '../cover';
import { grenade, palette } from '../constants';
import { readNum, readRecord } from '../keep';
import { belowHorizon, fieldShare, type FrameLayout } from '../layout';
import { blit } from './blit';
import type { Debris } from './debris';
import { cropOpaque, hash, Pix } from './pix';
import { SheetBurn } from './sheetBurn';
import { copySkin, mix, type Skin } from './skin';

type Unit = {
  index: number;
  image: Phaser.GameObjects.Image;
  skinKey: string;
  skin: Skin;
  rx: number;
  ry: number;
  score: number;
  maxHp: number;
  hp: number;
  flash: number;
  up: boolean;
  /** Верх уже стёрт. Повторный place подошву не режет ещё раз. */
  stub: boolean;
  x: number;
  sole: number;
  w: number;
  h: number;
};

/**
 * Передвижной генератор на площадке.
 * Подошва — доля опорного поля вниз от горизонта.
 * Лист своими пикселями, глубина его не уменьшает.
 */
export type GeneratorMark = {
  /** Доля поля: 0 слева, 1 справа. */
  x: number;
  /** Подошва: доля опорного поля вниз от горизонта. */
  y: number;
  /**
   * Очки в момент разрушения. Нет — номинал генератора.
   * Бонус берётся из списка картинки.
   */
  score?: number;
};

type Shard = {
  image: Phaser.GameObjects.Image;
  key: string;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  max: number;
};

/** Дверь листа: рассыпавшиеся буквы сидят в этом прямоугольнике. */
const door = { x: 23, y: 29, w: 12, h: 4 };

/**
 * GEN, 3×4. Промежуток — одна колонка двери.
 * Тёмная краска поверх серой двери.
 */
const word = ['###.###.#.#', '#...#...###', '#.#.##..#.#', '###.###.#.#'];

/** Лист и то, что код дописывает поверх. Погрузчик берёт тот же слом. */
export type SheetRig = {
  key: string;
  prefix: string;
  /** Буквы двери и горка у колеса. У погрузчика этого нет. */
  paint: boolean;
};

const generatorSheet: SheetRig = {
  key: 'generator',
  prefix: 'generator',
  paint: true,
};

/**
 * Генератор площадки. Лист своими пикселями, глубина его не уменьшает.
 * Очередь сыплет искры. Разрыв снимает сразу.
 * Слом рвёт верх на куски: каждый летит в свою сторону.
 * Остаются нижние 30%. С обреза идут пламя и дым. Подошва на месте.
 * Очки и доля из списка картинки — в момент слома.
 * Сломанный пулю не держит.
 * Автомат бьёт на 0.5: двенадцать жизней — двадцать четыре попадания.
 */
export class Generators {
  /** Кадр 56×64. */
  private static readonly sheetUrl = 'assets/generator.png';
  private static readonly hp = 12;
  private static readonly score = 1000;
  /** Нижняя доля листа. Верх летит, подошва на том же пикселе. */
  private static readonly remains = 0.3;

  private readonly units: Unit[];
  private shards: Shard[] = [];
  private shardSeq = 0;
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly debris: Debris;
  private readonly fire: SheetBurn;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;
  private readonly sheetKey: string;
  private readonly prefix: string;
  private readonly paint: boolean;

  static load(scene: Phaser.Scene): void {
    scene.load.image(generatorSheet.key, Generators.sheetUrl);
  }

  constructor(
    scene: Phaser.Scene,
    marks: readonly GeneratorMark[],
    field: Phaser.GameObjects.Container,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
    sheet: SheetRig = generatorSheet,
  ) {
    this.scene = scene;
    this.debris = debris;
    this.onBreak = onBreak;
    this.sheetKey = sheet.key;
    this.prefix = sheet.prefix;
    this.paint = sheet.paint;
    this.fire = new SheetBurn(scene, 1.18);
    this.units = marks.map((mark, index) => {
      const skinKey = `${this.prefix}-skin-${index}`;
      const skin = this.dress(skinKey);
      const image = scene.add
        .image(0, 0, skinKey)
        .setOrigin(0.5, 1)
        .setVisible(false);
      return {
        index,
        image,
        skinKey,
        skin,
        rx: mark.x,
        ry: mark.y,
        score: mark.score ?? Generators.score,
        maxHp: Generators.hp,
        hp: Generators.hp,
        flash: 0,
        up: true,
        stub: false,
        x: 0,
        sole: 0,
        w: skin.w,
        h: skin.h,
      };
    });
    const order = [...this.units].sort((a, b) => a.ry - b.ry);
    for (const unit of order) {
      field.add(unit.image);
    }
  }

  note(): { hp: number; up: boolean }[] {
    return this.units.map((unit) => ({
      hp: unit.hp,
      up: unit.up,
    }));
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const unit = this.units[index];
      const row = readRecord(item);
      if (!unit || !row) {
        return;
      }
      const hp = readNum(row.hp);
      if (row.up === false || (hp !== null && hp <= 0)) {
        unit.up = false;
        unit.hp = 0;
        return;
      }
      unit.up = true;
      unit.hp =
        hp === null ? unit.maxHp : Math.min(unit.maxHp, Math.max(0, hp));
    });
  }

  place(view: FrameLayout): void {
    this.view = view;
    const field = view.field;
    for (const unit of this.units) {
      unit.x = field.x + unit.rx * field.width;
      unit.sole = field.y + belowHorizon(unit.ry, field);
      const x = Math.round(unit.x);
      const y = Math.round(unit.sole);
      unit.image.setPosition(x, y);
      unit.image.setDisplaySize(unit.w, unit.h);
      unit.image.setVisible(true);
      if (!unit.up) {
        this.crop(unit);
        this.light(unit);
      }
    }
  }

  step(delta: number): void {
    for (const unit of this.units) {
      unit.flash = Math.max(0, unit.flash - delta);
      if (!unit.up) {
        continue;
      }
      if (unit.flash > 0) {
        unit.image.setTint(palette.sparkLite);
      } else {
        unit.image.clearTint();
      }
    }
    this.tickShards(delta);
    this.fire.step(delta);
  }

  draw(): void {
    this.fire.draw();
  }

  /** Плотный пиксель. Ближний силуэт закрывает. Сломанный пулю не берёт. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const unit of this.units) {
      if (!unit.up || unit.w < 1) {
        continue;
      }
      out.push(
        shotFace(
          unit.image,
          this.body(unit),
          (x, y) => this.solid(unit, x, y),
          (x, y) => {
            this.wound(unit, amount, x, y);
          },
        ),
      );
    }
    return out;
  }

  /** Целый лист закрывает пехоту за собой. Нижние 30% — нет. */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const unit of this.units) {
      if (!unit.up || unit.w < 1) {
        continue;
      }
      const box = this.body(unit);
      out.push({
        box,
        sole: box.bottom,
        opaque: (x, y) => this.solid(unit, x, y),
      });
    }
    return out;
  }

  /** Разрыв снимает машину, чей металл входит в круг. */
  blast(x: number, y: number): void {
    for (const unit of this.units) {
      if (!unit.up || unit.w < 1) {
        continue;
      }
      if (!this.metalInCircle(unit, x, y, grenade.blastRadius)) {
        continue;
      }
      this.wound(unit, unit.hp, x, y);
    }
  }

  /**
   * Своя копия листа. Горка у колеса — iron и pebble.
   * Буквы на двери, если они рассыпались, заменяются короткой надписью.
   */
  private dress(destKey: string): Skin {
    copySkin(this.scene, this.sheetKey, destKey);
    const pix = this.readCanvas(destKey);
    if (this.paint) {
      this.fixLetters(pix);
      this.paintMound(pix);
    }
    const cropped = cropOpaque(pix)?.pix ?? pix;
    blit(this.scene, destKey, cropped);
    return this.skinOf(destKey, cropped);
  }

  private fixLetters(pix: Pix): void {
    for (let y = door.y; y < door.y + door.h; y += 1) {
      for (let x = door.x; x < door.x + door.w; x += 1) {
        if (this.colorAt(pix, x, y) === palette.enemyShade) {
          pix.px(x, y, palette.iron);
        }
      }
    }
    word.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx += 1) {
        if (row[dx] === '#') {
          pix.px(door.x + 1 + dx, door.y + dy, palette.line);
        }
      }
    });
  }

  /** Серая горка слева от колеса. Уже занятый пиксель листа не трогает. */
  private paintMound(pix: Pix): void {
    const sole = this.inkBottom(pix);
    const wheel = this.inkLeft(pix, sole - 16, sole);
    const crest = [1, 2, 3, 5, 6, 5, 4, 6, 5, 3, 2, 1];
    const x0 = Math.max(0, wheel - crest.length);
    for (let i = 0; i < crest.length; i += 1) {
      const x = x0 + i;
      const rise = crest[i] ?? 1;
      for (let y = sole - rise; y <= sole; y += 1) {
        if (this.alphaAt(pix, x, y) > 20) {
          continue;
        }
        const tone = hash(x, y) % 3 === 0 ? palette.pebble : palette.iron;
        pix.px(x, y, y === sole - rise ? palette.line : tone);
      }
    }
  }

  private wound(unit: Unit, amount: number, x: number, y: number): void {
    if (!unit.up || amount <= 0) {
      return;
    }
    unit.hp -= amount;
    unit.flash = 70;
    if (unit.hp > 0) {
      this.debris.burst(x, y, 'spark', false, 'field');
      return;
    }
    unit.hp = 0;
    unit.up = false;
    unit.flash = 0;
    unit.image.clearTint();
    this.debris.burst(x, y, 'spark', true, 'field');
    this.shatter(unit);
    this.crop(unit);
    this.light(unit);
    const field = this.view?.field;
    const at = field
      ? fieldShare(field, unit.x, unit.sole)
      : { rx: unit.rx, ry: unit.ry };
    this.onBreak(unit.score, at.rx, at.ry);
  }

  /**
   * Верх режется клетками. Пустая клетка не летит.
   * Нижние 30% остаются на листе, подошва не прыгает.
   */
  private shatter(unit: Unit): void {
    const src = this.sheetPixels(unit.skinKey);
    if (!src || unit.w < 2 || unit.h < 2) {
      return;
    }
    const cell = 8;
    const keep = Math.round(unit.h * (1 - Generators.remains));
    const left = unit.x - unit.w / 2;
    const top = unit.sole - unit.h;
    const cx = unit.x;
    const cy = top + keep / 2;
    const cols = Math.ceil(unit.w / cell);
    const rows = Math.ceil(keep / cell);
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = col * cell;
        const y = row * cell;
        const cw = Math.min(cell, unit.w - x);
        const ch = Math.min(cell, keep - y, unit.h - y);
        const pix = this.cropCell(src, x, y, cw, ch);
        if (!pix) {
          continue;
        }
        const piece = `${this.prefix}-shard-${this.shardSeq}`;
        this.shardSeq += 1;
        blit(this.scene, piece, pix);
        const px = left + x + cw / 2;
        const py = top + y + ch / 2;
        const kick = this.fling(px - cx, py - cy);
        const life = 520 + Math.random() * 260;
        const image = this.scene.add
          .image(px, py, piece)
          .setOrigin(0.5, 0.5)
          .setDisplaySize(cw, ch)
          .setDepth(3.3);
        this.shards.push({
          image,
          key: piece,
          vx: kick.vx,
          vy: kick.vy,
          spin: (Math.random() < 0.5 ? -1 : 1) * (200 + Math.random() * 280),
          life,
          max: life,
        });
      }
    }
  }

  private tickShards(delta: number): void {
    const dt = delta / 1000;
    const next: Shard[] = [];
    for (const shard of this.shards) {
      shard.life -= delta;
      if (shard.life <= 0) {
        shard.image.destroy();
        this.scene.textures.remove(shard.key);
        continue;
      }
      shard.vy += 780 * dt;
      shard.image.x += shard.vx * dt;
      shard.image.y += shard.vy * dt;
      shard.image.angle += shard.spin * dt;
      const k = shard.life / shard.max;
      shard.image.setAlpha(k > 0.4 ? 1 : k / 0.4);
      next.push(shard);
    }
    this.shards = next;
  }

  /** Нижние 30%. Верх стирается, подошва остаётся на месте. */
  private crop(unit: Unit): void {
    if (unit.stub) {
      return;
    }
    unit.stub = true;
    this.cutStub(unit.skinKey, unit.skin.mask);
  }

  /**
   * Языки на обрезе оставшейся доли.
   * Повтор сдвигает очаги, не плодит новые.
   */
  private light(unit: Unit): void {
    const lip = unit.sole - unit.h * Generators.remains;
    const left = unit.x - unit.w / 2;
    this.fire.light(unit.index, [
      { x: left + unit.w * 0.38, y: lip },
      { x: left + unit.w * 0.64, y: lip },
    ]);
  }

  /** Оставляет нижнюю долю. Рваный край, подошва на том же пикселе. */
  private cutStub(key: string, mask: Uint8Array): void {
    const tex = this.scene.textures.get(key) as Phaser.Textures.CanvasTexture;
    const w = tex.width;
    const h = tex.height;
    const ctx = tex.context;
    const image = ctx.getImageData(0, 0, w, h);
    const data = image.data;
    const base = Math.round(h * (1 - Generators.remains));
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

  private body(unit: Unit): HitBox {
    return {
      left: unit.x - unit.w / 2,
      right: unit.x + unit.w / 2,
      top: unit.sole - unit.h,
      bottom: unit.sole,
    };
  }

  private solid(unit: Unit, x: number, y: number): boolean {
    const mask = unit.skin.mask;
    if (unit.w < 1 || unit.h < 1) {
      return false;
    }
    const left = unit.x - unit.w / 2;
    const top = unit.sole - unit.h;
    const tx = Math.floor(x - left);
    const ty = Math.floor(y - top);
    if (tx < 0 || ty < 0 || tx >= unit.skin.w || ty >= unit.skin.h) {
      return false;
    }
    return mask[ty * unit.skin.w + tx] === 1;
  }

  private metalInCircle(
    unit: Unit,
    x: number,
    y: number,
    radius: number,
  ): boolean {
    if (!circleHitsRect(x, y, radius, this.body(unit))) {
      return false;
    }
    const box = this.body(unit);
    const r2 = radius * radius;
    const x0 = Math.max(box.left, x - radius);
    const x1 = Math.min(box.right, x + radius);
    const y0 = Math.max(box.top, y - radius);
    const y1 = Math.min(box.bottom, y + radius);
    for (let py = Math.floor(y0); py <= y1; py += 1) {
      for (let px = Math.floor(x0); px <= x1; px += 1) {
        const dx = px - x;
        const dy = py - y;
        if (dx * dx + dy * dy > r2) {
          continue;
        }
        if (this.solid(unit, px, py)) {
          return true;
        }
      }
    }
    return false;
  }

  private sheetPixels(key: string): ImageData | null {
    if (!this.scene.textures.exists(key)) {
      return null;
    }
    const image = this.scene.textures
      .get(key)
      .getSourceImage() as HTMLCanvasElement;
    if (typeof image.getContext !== 'function') {
      return null;
    }
    const ctx = image.getContext('2d');
    if (!ctx || image.width < 2 || image.height < 2) {
      return null;
    }
    return ctx.getImageData(0, 0, image.width, image.height);
  }

  /** Клетка листа. Почти пустая в полёт не идёт. */
  private cropCell(
    src: ImageData,
    x: number,
    y: number,
    w: number,
    h: number,
  ): Pix | null {
    if (w < 1 || h < 1 || x + w > src.width || y + h > src.height) {
      return null;
    }
    const pix = new Pix(w, h);
    let solidCount = 0;
    const row = src.width * 4;
    for (let yy = 0; yy < h; yy += 1) {
      for (let xx = 0; xx < w; xx += 1) {
        const from = (y + yy) * row + (x + xx) * 4;
        const i = (yy * w + xx) * 4;
        pix.data[i] = src.data[from] ?? 0;
        pix.data[i + 1] = src.data[from + 1] ?? 0;
        pix.data[i + 2] = src.data[from + 2] ?? 0;
        pix.data[i + 3] = src.data[from + 3] ?? 0;
        if ((src.data[from + 3] ?? 0) > 20) {
          solidCount += 1;
        }
      }
    }
    if (solidCount < 4) {
      return null;
    }
    return pix;
  }

  /** Скорость от середины. Середина берёт случайный угол, край — свой. */
  private fling(dx: number, dy: number): { vx: number; vy: number } {
    const reach = Math.hypot(dx, dy);
    let ang = reach < 3 ? Math.random() * Math.PI * 2 : Math.atan2(dy, dx);
    ang += (Math.random() - 0.5) * 0.8;
    const kick = 140 + Math.random() * 180;
    return {
      vx: Math.cos(ang) * kick,
      vy: Math.sin(ang) * kick - 70 - Math.random() * 110,
    };
  }

  private readCanvas(key: string): Pix {
    const tex = this.scene.textures.get(key) as Phaser.Textures.CanvasTexture;
    const image = tex.context.getImageData(0, 0, tex.width, tex.height);
    const pix = new Pix(tex.width, tex.height);
    pix.data.set(image.data);
    return pix;
  }

  private skinOf(key: string, pix: Pix): Skin {
    const mask = new Uint8Array(pix.w * pix.h);
    for (let i = 0; i < mask.length; i += 1) {
      mask[i] = pix.data[i * 4 + 3]! > 20 ? 1 : 0;
    }
    return { key, w: pix.w, h: pix.h, mask };
  }

  private inkBottom(pix: Pix): number {
    for (let y = pix.h - 1; y >= 0; y -= 1) {
      for (let x = 0; x < pix.w; x += 1) {
        if (this.alphaAt(pix, x, y) > 20) {
          return y;
        }
      }
    }
    return pix.h - 1;
  }

  private inkLeft(pix: Pix, y0: number, y1: number): number {
    let left = pix.w;
    const top = Math.max(0, y0);
    const bottom = Math.min(pix.h - 1, y1);
    for (let y = top; y <= bottom; y += 1) {
      for (let x = 0; x < pix.w; x += 1) {
        if (this.alphaAt(pix, x, y) > 20 && x < left) {
          left = x;
        }
      }
    }
    return left;
  }

  private alphaAt(pix: Pix, x: number, y: number): number {
    if (x < 0 || y < 0 || x >= pix.w || y >= pix.h) {
      return 0;
    }
    return pix.data[(y * pix.w + x) * 4 + 3] ?? 0;
  }

  private colorAt(pix: Pix, x: number, y: number): number {
    if (this.alphaAt(pix, x, y) === 0) {
      return -1;
    }
    const i = (y * pix.w + x) * 4;
    const r = pix.data[i] ?? 0;
    const g = pix.data[i + 1] ?? 0;
    const b = pix.data[i + 2] ?? 0;
    return (r << 16) | (g << 8) | b;
  }
}
