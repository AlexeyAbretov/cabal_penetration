import Phaser from 'phaser';
import { circleHitsRect, type HitBox } from '../../combat';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import { grenade } from '../../constants';
import { palette } from '../../palette';
import { readNum, readRecord } from '../../fieldSnapshot';
import { belowHorizon, fieldShare, type FrameLayout } from '../../layout';
import { blit } from '../blit';
import type { Debris } from '../debris';
import { cropOpaque, hash, Pix } from '../pix';
import { SheetBurn } from '../sheetBurn';
import { copySkin, mix, type Skin } from '../skin';
import {
  sheetMetalSpec,
  type SheetMetalMark,
  type SheetMetalSpec,
} from './specs';

type Unit = {
  index: number;
  image: Phaser.GameObjects.Image;
  skinKey: string;
  skin: Skin;
  spec: SheetMetalSpec;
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

type Shard = {
  image: Phaser.GameObjects.Image;
  key: string;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  max: number;
};

/**
 * Лист PNG на поле: искры, разрыв, осколки, 30% остова, огонь с обреза.
 */
export class SheetMetalRigs {
  private readonly units: Unit[];
  private shards: Shard[] = [];
  private shardSeq = 0;
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly debris: Debris;
  private readonly fire: SheetBurn;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;

  static loadSheet(
    scene: Phaser.Scene,
    sheet: Pick<SheetMetalSpec, 'sheetKey' | 'sheetUrl'>,
  ): void {
    scene.load.image(sheet.sheetKey, sheet.sheetUrl);
  }

  constructor(
    scene: Phaser.Scene,
    marks: readonly SheetMetalMark[],
    field: Phaser.GameObjects.Container,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.debris = debris;
    this.onBreak = onBreak;
    const fireDepth =
      marks.length === 0
        ? 1.18
        : Math.max(...marks.map((mark) => sheetMetalSpec(mark.kind).fireScale));
    this.fire = new SheetBurn(scene, fireDepth);
    this.units = marks.map((mark, index) => {
      const spec = sheetMetalSpec(mark.kind);
      const skinKey = `${spec.idPrefix}-skin-${index}`;
      const skin = this.dress(skinKey, spec);
      const image = scene.add
        .image(0, 0, skinKey)
        .setOrigin(0.5, 1)
        .setVisible(false);
      return {
        index,
        image,
        skinKey,
        skin,
        spec,
        rx: mark.x,
        ry: mark.y,
        score: mark.score ?? spec.score,
        maxHp: spec.hp,
        hp: spec.hp,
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

  /** Своя копия листа. Берём PNG как есть, обрезаем прозрачность. */
  private dress(destKey: string, spec: SheetMetalSpec): Skin {
    copySkin(this.scene, spec.sheetKey, destKey);
    const pix = this.readCanvas(destKey);
    const cropped = cropOpaque(pix)?.pix ?? pix;
    blit(this.scene, destKey, cropped);
    return this.skinOf(destKey, cropped);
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
    const keep = Math.round(unit.h * (1 - unit.spec.remains));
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
        const piece = `${unit.spec.idPrefix}-shard-${this.shardSeq}`;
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
    this.cutStub(unit, unit.skin.mask);
  }

  /**
   * Языки на обрезе оставшейся доли.
   * Повтор сдвигает очаги, не плодит новые.
   */
  private light(unit: Unit): void {
    const lip = unit.sole - unit.h * unit.spec.remains;
    const left = unit.x - unit.w / 2;
    this.fire.light(unit.index, [
      { x: left + unit.w * 0.38, y: lip },
      { x: left + unit.w * 0.64, y: lip },
    ]);
  }

  /** Оставляет нижнюю долю. Рваный край, подошва на том же пикселе. */
  private cutStub(unit: Unit, mask: Uint8Array): void {
    const key = unit.skinKey;
    const tex = this.scene.textures.get(key) as Phaser.Textures.CanvasTexture;
    const w = tex.width;
    const h = tex.height;
    const ctx = tex.context;
    const image = ctx.getImageData(0, 0, w, h);
    const data = image.data;
    const base = Math.round(h * (1 - unit.spec.remains));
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
}
