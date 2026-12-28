import Phaser from 'phaser';
import { palette } from '../palette';
import {
  belowHorizon,
  fieldScale,
  fitScale,
  yardX,
  type Rect,
} from '../layout';
import { groundScale } from '../world/village';
import type { BarrelMark } from './barrels.types';
import { woodFrames } from './woodFrames';
import { blit, ensureCanvas } from '../gfx/blit';
import { disc, hash, Pix } from '../gfx/pix';
import { shade } from '../gfx/shade';
import {
  barrelBlast,
  barrelFace,
  barrelShield,
  breakAt,
  takeLife,
  type Barrel,
  type BarrelFx,
  type BarrelPose,
  type BarrelRow,
} from './barrel';

/**
 * Деревянная бочка. Свой рисунок и щепа.
 * Сломанная оставляет рваную нижнюю половину. Холст тот же, низ не прыгает.
 */
export class WoodBarrel implements Barrel, BarrelPose {
  static readonly hp = 6;
  static readonly score = 500;
  /** Пиксели у ближнего края, до глубины. */
  static readonly width = 20;
  static readonly height = 28;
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
  private readonly frame?: { whole: Pix; broken: Pix };
  private readonly score: number;
  private readonly maxHp: number;
  private hp: number;
  private readonly key: string;
  private sig = '';

  constructor(
    private readonly scene: Phaser.Scene,
    index: number,
    mark: BarrelMark,
    layer: Phaser.GameObjects.Container,
    private readonly fx: BarrelFx,
  ) {
    this.rx = mark.x;
    this.ry = mark.y;
    this.dx = mark.dx ?? 0;
    this.horizon = mark.horizon ?? false;
    this.frame = mark.woodFrame && woodFrames[mark.woodFrame];
    this.score = mark.score ?? WoodBarrel.score;
    this.maxHp = WoodBarrel.hp;
    this.hp = WoodBarrel.hp;
    this.key = `barrel-${index}`;
    this.image = scene.add
      .image(0, 0, ensureCanvas(scene, this.key))
      .setOrigin(0.5, 0.5)
      .setDepth(0.4)
      .setVisible(false);
    layer.add(this.image);
  }

  note(): BarrelRow {
    return {
      hp: this.hp,
      whole: this.whole,
      hits: [],
      shots: 0,
    };
  }

  recall(row: Record<string, unknown>): void {
    const life = takeLife(row, this.hp, this.maxHp, this.whole);
    this.hp = life.hp;
    this.whole = life.whole;
  }

  place(field: Rect): void {
    const ground = this.horizon
      ? field.y + belowHorizon(this.ry, field)
      : field.y + this.ry * field.height;
    const scale = this.frame ? 1 : this.depthScale(ground, field);
    const x = this.horizon ? yardX(field, this.rx) : this.rx * field.width;
    this.x = field.x + x + this.dx * scale;
    this.w =
      this.frame?.whole.w ?? Math.max(8, Math.round(WoodBarrel.width * scale));
    this.h =
      this.frame?.whole.h ??
      Math.max(10, Math.round(WoodBarrel.height * scale));
    this.y = this.horizon ? ground - this.h / 2 : ground;
    this.image.setDepth(0.4 + this.y / 10000);
    this.paint();
  }

  private depthScale(ground: number, field: Rect): number {
    if (field.projected) {
      return groundScale(ground, field);
    }
    const fit = fitScale(field);
    const scale = fieldScale(ground, field) * fit;
    if (!this.horizon) {
      return scale;
    }
    const stand = Math.max(10, Math.round(WoodBarrel.height * scale));
    return fieldScale(ground - stand / 2, field) * fit;
  }

  step(_delta: number): void {
    return;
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
    if (this.hp > 0) {
      this.fx.spawn(x, y, 0.55, 0, 4);
      return;
    }
    this.whole = false;
    const at = breakAt(this.x, this.y, this.rx, this.ry, this.fx.field());
    this.fx.onBreak(this.score, at.rx, at.ry);
    this.fx.spawn(this.x, this.y - this.h * 0.28, 1, 2, 8);
    this.fx.spawn(x, y, 0.85, 1, 4);
    this.paint();
  }

  private paint(): void {
    if (this.w < 1 || this.h < 1) {
      this.image.setVisible(false);
      this.sig = '';
      this.mask = null;
      return;
    }
    const sig = `${this.w}.${this.h}.${this.whole ? 0 : 1}`;
    if (sig === this.sig && this.mask) {
      this.image.setPosition(Math.round(this.x), Math.round(this.y));
      return;
    }
    this.sig = sig;
    const art =
      this.frame?.[this.whole ? 'whole' : 'broken'] ??
      paintBarrel(this.w, this.h, !this.whole);
    this.mask = shade(art);
    blit(this.scene, this.key, art);
    this.image.setTexture(this.key);
    this.image.setDisplaySize(this.w, this.h);
    this.image.setPosition(Math.round(this.x), Math.round(this.y));
    this.image.setVisible(true);
  }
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
