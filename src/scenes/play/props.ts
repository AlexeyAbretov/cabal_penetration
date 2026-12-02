import Phaser from 'phaser';
import type { GroundAt } from '../../campaign/ground';
import { centerBox, circleHitsRect, type HitBox } from '../../combat';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import { grenade, scenery, type PropKind } from '../../constants';
import { readNum, readRecord, type PropRow } from '../../keep';
import type { PropMark } from '../../types/prop';
import {
  belowHorizon,
  fieldScale,
  fitScale,
  wallTopY,
  type FrameLayout,
} from '../../layout';
import { blit, ensureCanvas } from './blit';
import { paintCrate, paintCrateScrap } from './crateDraw';
import {
  crateBreakKey,
  crateIdleKey,
  crateReady,
  crateSheetSize,
  type CrateLook,
} from './crateSheet';
import { Debris, onFace } from './debris';
import { paintBush } from './plants';
import type { Pix } from './pix';
import { paintSeat } from './seat';
import type { Sparks } from './sparks';

type Prop = {
  kind: PropKind;
  rx: number;
  ry: number;
  hp: number;
  flash: number;
  alive: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  baseW: number;
  baseH: number;
  /** Метка задала ширину. Иначе кадр листа. */
  fixedW: boolean;
  /** Метка задала высоту. Иначе кадр листа. */
  fixedH: boolean;
  score: number;
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | null;
  key: string;
  paintedW: number;
  paintedH: number;
  paintedStage: number;
  paintedFlash: boolean;
  paintedRuin: boolean;
  /** Ролик разрушения ящика. */
  breaking: boolean;
  /** Подошва ящика на земле. */
  sole: number;
  /** Плотные пиксели листа. Пустой край прямоугольника пехоту не закрывает. */
  mask: Uint8Array | null;
};

/**
 * Куст, военный ящик и жёлтая стопка. Куст — пиксели, глубина его уменьшает.
 * Ящик — лист своими пикселями, глубина его не уменьшает.
 * w и h метки задают ящик в пикселях. Нет — кадр листа.
 * Хитбокс со стадией не сжимается.
 * Разрушение берёт долю из списка картинки. Граната сносит куст и тоже
 * роняет. Ящик она только колет.
 * С первой раны у куста на земле листья. Снесённый ящик оставляет низ.
 * Подошва ящика сажается на газон.
 */
export class Props {
  private props: Prop[];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly seatGfx: Phaser.GameObjects.Graphics;
  private readonly at: GroundAt;
  private readonly sparks: Sparks;
  private readonly debris: Debris;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;

  constructor(
    scene: Phaser.Scene,
    marks: readonly PropMark[],
    at: GroundAt,
    sparks: Sparks,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.at = at;
    this.sparks = sparks;
    this.debris = debris;
    this.onBreak = onBreak;
    this.seatGfx = scene.add.graphics().setDepth(2.48);
    this.props = marks.map((mark, index) => {
      const spec = scenery[mark.kind];
      const key = `prop-${index}`;
      ensureCanvas(scene, key);
      const look = isCrate(mark.kind) ? lookOf(mark.kind) : null;
      const sprite =
        look && crateReady(scene, look)
          ? scene.add
              .sprite(0, 0, crateIdleKey(look))
              .setOrigin(0.5, 1)
              .setDepth(2.5)
              .setVisible(false)
          : scene.add
              .image(0, 0, ensureCanvas(scene, key))
              .setOrigin(0.5, isCrate(mark.kind) ? 1 : 0.5)
              .setDepth(2.5)
              .setVisible(false);
      return {
        kind: mark.kind,
        rx: mark.x,
        ry: mark.y,
        hp: spec.hp,
        flash: 0,
        alive: true,
        x: 0,
        y: 0,
        w: mark.w ?? spec.width,
        h: mark.h ?? spec.height,
        baseW: mark.w ?? spec.width,
        baseH: mark.h ?? spec.height,
        fixedW: mark.w !== undefined,
        fixedH: mark.h !== undefined,
        score: mark.score ?? spec.score,
        sprite,
        key,
        paintedW: 0,
        paintedH: 0,
        paintedStage: -1,
        paintedFlash: false,
        paintedRuin: false,
        breaking: false,
        sole: 0,
        mask: null,
      };
    });
  }

  note(): PropRow[] {
    return this.props.map((prop) => ({ hp: prop.hp, alive: prop.alive }));
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const prop = this.props[index];
      const row = readRecord(item);
      if (!prop || !row) {
        return;
      }
      const spec = scenery[prop.kind];
      const hp = readNum(row.hp);
      if (hp !== null) {
        prop.hp = Math.min(spec.hp, Math.max(0, hp));
      }
      if (row.alive === false) {
        prop.alive = false;
        prop.hp = 0;
      }
    });
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(delta: number): void {
    for (const prop of this.props) {
      prop.flash = Math.max(0, prop.flash - delta);
    }
    this.place();
  }

  /** Куст — по листве, ящик — по прямоугольнику. Ближний силуэт закрывает. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const prop of this.props) {
      const sprite = prop.sprite;
      if (!prop.alive || !sprite) {
        continue;
      }
      const bush = prop.kind === 'bush';
      const face = bush
        ? bushBox(prop)
        : centerBox(prop.x, prop.y, prop.w, prop.h);
      const solid =
        bush && prop.mask
          ? (x: number, y: number) => bushOpaque(prop, x, y)
          : () => true;
      out.push(
        shotFace(sprite, face, solid, (x, y) => {
          this.wound(prop, amount, x, y);
          this.bury();
        }),
      );
    }
    return out;
  }

  /**
   * Живой куст закрывает пехоту плотным пикселем. Ящик — всем прямоугольником.
   */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const prop of this.props) {
      if (!prop.alive) {
        continue;
      }
      if (prop.kind === 'bush') {
        if (!prop.mask || prop.paintedW < 1) {
          continue;
        }
        const box = bushBox(prop);
        out.push({
          box,
          sole: box.bottom,
          opaque: (x, y) => bushOpaque(prop, x, y),
        });
        continue;
      }
      const box = centerBox(prop.x, prop.y, prop.w, prop.h);
      out.push({ box, sole: box.bottom });
    }
    return out;
  }

  /**
   * Куст берётся по листве: круг задел прямоугольник кроны. Ящик — по центру.
   */
  blast(x: number, y: number): void {
    for (const prop of this.props) {
      if (!prop.alive) {
        continue;
      }
      const foliage = centerBox(prop.x, prop.y, prop.w, prop.h);
      const hit =
        prop.kind === 'bush'
          ? circleHitsRect(x, y, grenade.blastRadius, foliage)
          : Math.hypot(prop.x - x, prop.y - y) <= grenade.blastRadius;
      if (!hit) {
        continue;
      }
      const amount = prop.kind === 'bush' ? prop.hp : grenade.propHits;
      this.wound(prop, amount, x, y);
    }
    this.bury();
  }

  draw(): void {
    const view = this.view;
    const ordered = this.props
      .filter(
        (prop) => prop.alive || prop.kind === 'bush' || isCrate(prop.kind),
      )
      .sort((a, b) => a.y - b.y);
    this.seatGfx.clear();
    for (const prop of ordered) {
      if (prop.kind === 'bush') {
        this.drawBush(prop);
      } else {
        this.drawCrate(prop);
      }
    }
    if (view) {
      this.paintCrateSeats(view);
    }
  }

  private place(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    const field = view.field;
    const ceiling = wallTopY(view.track);
    for (const prop of this.props) {
      if (!prop.alive && prop.kind !== 'bush' && !isCrate(prop.kind)) {
        continue;
      }
      if (isCrate(prop.kind)) {
        let sole = Math.round(field.y + belowHorizon(prop.ry, field));
        const maxSole = ceiling - 4;
        if (sole > maxSole) {
          sole = maxSole;
        }
        const sheet = crateSheetSize(lookOf(prop.kind));
        const w = prop.fixedW ? prop.baseW : (sheet?.w ?? prop.baseW);
        const h = prop.fixedH ? prop.baseH : (sheet?.h ?? prop.baseH);
        prop.sole = sole;
        prop.x = field.x + prop.rx * field.width;
        prop.w = w;
        prop.h = h;
        prop.y = sole - h / 2;
        continue;
      }
      let y = field.y + prop.ry * field.height;
      let scale = fieldScale(y, field) * fitScale(field);
      let h = prop.baseH * scale;
      const maxY = ceiling - h / 2 - 4;
      if (y > maxY) {
        y = maxY;
        scale = fieldScale(y, field) * fitScale(field);
        h = prop.baseH * scale;
      }
      prop.x = field.x + prop.rx * field.width;
      prop.y = y;
      prop.sole = y + h / 2;
      prop.w = prop.baseW * scale;
      prop.h = h;
    }
  }

  private wound(prop: Prop, amount: number, x: number, y: number): void {
    if (!prop.alive) {
      return;
    }
    prop.hp -= amount;
    if (prop.kind === 'bush') {
      prop.flash = 70;
    }
    const killing = prop.hp <= 0;
    if (isCrate(prop.kind)) {
      const face = centerBox(prop.x, prop.y, prop.w, prop.h);
      const spot = onFace(face, x, y);
      this.debris.burst(spot.x, spot.y, 'spark', killing, 'field');
    }
    if (!killing) {
      this.sparks.add(prop.x, prop.y, 80, 'chip');
      return;
    }
    prop.alive = false;
    const look = isCrate(prop.kind) ? lookOf(prop.kind) : null;
    if (look && crateReady(this.scene, look)) {
      prop.breaking = true;
      prop.paintedW = 0;
      const sprite = prop.sprite as Phaser.GameObjects.Sprite;
      sprite.setPosition(Math.round(prop.x), Math.round(prop.sole));
      fitCrate(sprite, prop);
      sprite.setVisible(true);
      sprite.play(crateBreakKey(look));
      sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        prop.breaking = false;
        sprite.anims.stop();
        prop.paintedW = 0;
        prop.paintedRuin = false;
      });
    }
    this.sparks.add(prop.x, prop.y, 160, 'land');
    const view = this.view;
    const field = view?.field;
    const rx = field ? (prop.x - field.x) / Math.max(1, field.width) : prop.rx;
    const ry = field ? (prop.y - field.y) / Math.max(1, field.height) : prop.ry;
    this.onBreak(prop.score, rx, ry);
  }

  /** Мёртвый ящик остаётся кучей. Куст — листья на земле. */
  private bury(): void {
    this.props = this.props.filter(
      (prop) => prop.alive || prop.kind === 'bush' || isCrate(prop.kind),
    );
  }

  private drawBush(prop: Prop): void {
    const sprite = prop.sprite;
    if (!sprite) {
      return;
    }
    const w = Math.max(8, Math.round(prop.w));
    const h = Math.max(8, Math.round(prop.h));
    const stage = prop.alive ? stageOf(prop.kind, prop.hp) : 3;
    const flash = prop.flash > 0;
    if (
      w !== prop.paintedW ||
      h !== prop.paintedH ||
      stage !== prop.paintedStage ||
      flash !== prop.paintedFlash
    ) {
      const art = paintBush(w, h, stage, flash);
      blit(this.scene, prop.key, art);
      prop.mask = shade(art);
      sprite.setTexture(prop.key);
      sprite.setDisplaySize(w, h);
      prop.paintedW = w;
      prop.paintedH = h;
      prop.paintedStage = stage;
      prop.paintedFlash = flash;
    }
    sprite.setPosition(Math.round(prop.x), Math.round(prop.y));
    sprite.setDepth(2.5 + prop.y / 10000);
    sprite.setVisible(true);
  }

  private drawCrate(prop: Prop): void {
    const sprite = prop.sprite;
    if (!sprite) {
      return;
    }
    const look = lookOf(prop.kind);
    if (prop.breaking && crateReady(this.scene, look)) {
      sprite.setPosition(Math.round(prop.x), Math.round(prop.sole));
      fitCrate(sprite, prop);
      sprite.setDepth(2.5 + prop.sole / 10000);
      sprite.setVisible(true);
      return;
    }
    const w = Math.max(8, Math.round(prop.w));
    const h = Math.max(8, Math.round(prop.h));
    const ruin = !prop.alive;
    const stage = ruin ? 0 : stageOf(prop.kind, prop.hp);
    if (
      w !== prop.paintedW ||
      h !== prop.paintedH ||
      stage !== prop.paintedStage ||
      ruin !== prop.paintedRuin
    ) {
      const art = ruin ? paintCrateScrap(look) : paintCrate(stage, false, look);
      if (!art) {
        sprite.setVisible(false);
        return;
      }
      blit(this.scene, prop.key, art);
      sprite.setTexture(prop.key);
      const box = crateBox(prop, art.w, art.h);
      sprite.setDisplaySize(box.w, box.h);
      if (!prop.fixedW && !prop.fixedH) {
        prop.w = art.w;
        prop.h = art.h;
        prop.y = prop.sole - art.h / 2;
      }
      prop.paintedW = box.w;
      prop.paintedH = box.h;
      prop.paintedStage = stage;
      prop.paintedRuin = ruin;
    }
    sprite.setPosition(Math.round(prop.x), Math.round(prop.sole));
    sprite.setDepth(2.5 + prop.sole / 10000);
    sprite.setVisible(true);
  }

  /** Прямую подошву закрывает газон картинки. */
  private paintCrateSeats(view: FrameLayout): void {
    for (const prop of this.props) {
      if (!isCrate(prop.kind)) {
        continue;
      }
      if (prop.breaking) {
        continue;
      }
      const sprite = prop.sprite;
      if (!sprite?.visible) {
        continue;
      }
      paintSeat(
        this.seatGfx,
        this.scene,
        {
          x: prop.x,
          y: prop.sole,
          displayWidth: sprite.displayWidth,
          displayHeight: sprite.displayHeight,
          texture: sprite.texture,
        },
        view.field,
        view.track,
        3,
        { left: true, right: true, tuft: true },
        this.at,
        2,
      );
    }
  }
}

function bushBox(prop: Prop): HitBox {
  const left = Math.round(prop.x) - prop.paintedW / 2;
  const top = Math.round(prop.y) - prop.paintedH / 2;
  return {
    left,
    right: left + prop.paintedW,
    top,
    bottom: top + prop.paintedH,
  };
}

function bushOpaque(prop: Prop, x: number, y: number): boolean {
  const mask = prop.mask;
  if (!mask || prop.paintedW < 1) {
    return false;
  }
  const lx = Math.floor(x - (Math.round(prop.x) - prop.paintedW / 2));
  const ly = Math.floor(y - (Math.round(prop.y) - prop.paintedH / 2));
  if (lx < 0 || ly < 0 || lx >= prop.paintedW || ly >= prop.paintedH) {
    return false;
  }
  return mask[ly * prop.paintedW + lx] === 1;
}

/**
 * Плотный пиксель и его соседи. Дырка в листве пехоту не показывает, пустой
 * край кадра — показывает.
 */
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

/** Ручной размер метки. Без него кадр листа, пиксель в пиксель. */
function fitCrate(
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite,
  prop: Prop,
): void {
  const box = crateBox(prop, prop.w, prop.h);
  if (prop.fixedW || prop.fixedH) {
    sprite.setDisplaySize(box.w, box.h);
  } else {
    sprite.setScale(1);
  }
}

function crateBox(
  prop: Prop,
  nativeW: number,
  nativeH: number,
): { w: number; h: number } {
  return {
    w: prop.fixedW ? prop.w : nativeW,
    h: prop.fixedH ? prop.h : nativeH,
  };
}

function isCrate(kind: PropKind): boolean {
  return kind === 'crate' || kind === 'supply';
}

function lookOf(kind: PropKind): CrateLook {
  return kind === 'supply' ? 'supply' : 'military';
}

function stageOf(kind: PropKind, hp: number): number {
  const spec = scenery[kind];
  const lost = spec.hp - hp;
  if (lost <= 0) {
    return 0;
  }
  return Math.min(spec.stages - 1, Math.ceil(lost / (spec.hp / spec.stages)));
}
