import Phaser from 'phaser';
import type { GroundAt } from '../ground';
import { centerBox, circleHitsRect, type HitBox } from '../hit';
import { shotFace, type Cover, type ShotFace } from '../cover';
import { grenade } from '../constants';
import { scenery, type PropKind } from '../scenery';
import type { PropRow } from '../fieldSnapshot';
import { firmProp, type PropMark } from '../types/index';
import {
  belowHorizon,
  fieldScale,
  fitScale,
  yardX,
  wallTopY,
  type FrameLayout,
  type Rect,
} from '../layout';
import { blit, ensureCanvas } from './blit';
import {
  captureCrateSheet,
  crateIdleKey,
  crateLookOf,
  crateReady,
  crateSheetSize,
  isCrateKind,
  paintCrate,
  paintCrateScrap,
  playCrateBreak,
  type CrateLook,
} from './crates';
import { fieldBonusAt, noteHpAlive, recallHpAlive } from './sheetBreak';
import { Debris, onFace } from './debris';
import { boatFrame, paintBoat } from './boatDraw';
import { paintBush } from './bushDraw';
import { paintFern } from './fernDraw';
import { hash, type Pix } from './pix';
import { shade } from './shade';
import { paintLog } from './logDraw';
import { paintPalm } from './palmDraw';
import { paintSnag } from './snagDraw';
import { paintStick } from './stickDraw';
import { paintSeat } from './seat';
import type { Sparks } from './sparks';

type Prop = {
  kind: PropKind;
  byRoad: boolean;
  flowering: boolean;
  rx: number;
  ry: number;
  hp: number;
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
  /** Размер, с которым уже рисовали. У пальмы кадр бывает шире. */
  inkW: number;
  inkH: number;
  paintedStage: number;
  paintedRuin: boolean;
  /** Ролик разрушения ящика. */
  breaking: boolean;
  /** Подошва ящика на земле. */
  sole: number;
  /** Плотные пиксели листа. Пустой край прямоугольника пехоту не закрывает. */
  mask: Uint8Array | null;
  maskW: number;
  maskH: number;
  /** Место метки. Коряга, дерево и ветка берут отсюда рисунок. */
  seed: number;
  /** Дуга пальмы. У остальных видов пусто. */
  lean?: 'left' | 'right';
  /** Сила дуги пальмы. 1 — прежний наклон, больше 1 сильнее. */
  bow?: number;
  /** Нос лодки. У остальных видов пусто. */
  face?: 'left' | 'right';
  /** Градусы по часовой. 0 — вдоль кадра. Плюс опускает нос. */
  turn: number;
  /** Пальма, куст или папоротник. Пуля и граната не берут. */
  firm: boolean;
  /** Неповёрнутый кадр лодки после глубины. Рисуется он, не рамка. */
  bodyW: number;
  bodyH: number;
  /** Посадка низа ствола. Своя, чтобы лечь сразу над этим спрайтом. */
  seat: Phaser.GameObjects.Graphics | null;
  seatSig: string;
};

/**
 * Куст, папоротник, пальма, коряга, сломанное дерево, ветка, лодка,
 * ящик и стопка.
 * Куст, папоротник, пальма, коряга, дерево, ветка и лодка — пиксели,
 * глубина их уменьшает.
 * Куст, папоротник, пальма, коряга, дерево, ветка и лодка стоят
 * подошвой на доле поля. Одна доля — одна линия низа.
 * Коряга, дерево и ветка стоят в воде. Лодка — на песке, нос влево
 * или вправо и под углом: плюс опускает нос к солдату.
 * Ящик — лист своими пикселями, глубина его не уменьшает.
 * w и h метки задают ящик в пикселях. Нет — кадр листа.
 * Хитбокс со стадией не сжимается.
 * Разрушение берёт долю из списка картинки. Граната сносит куст,
 * папоротник, пальму, корягу, дерево, ветку и лодку и тоже роняет.
 * Пальма, куст и папоротник с firm остаются целыми.
 * Пуля и граната их не берут. В список бонусов не входят.
 * Пехоту за собой закрывают.
 * Ящик она только колет.
 * С первой раны у куста, папоротника и пальмы на земле листья,
 * у коряги — на воде. Лодка сыплет щепой.
 * Снесённый ящик оставляет низ. Сломанное дерево оставляет обломок.
 * Ветка стоит целой и оставляет короткий торчок. Лодка — доски.
 * Подошва ящика сажается на газон. Низ ствола пальмы, куста и
 * папоротника тоже: земля закрывает срез и кладёт короткую тень.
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
      const look = isCrateKind(mark.kind) ? crateLookOf(mark.kind) : null;
      const trunk =
        mark.kind === 'palm' || mark.kind === 'bush' || mark.kind === 'fern';
      const sprite =
        look && crateReady(scene, look)
          ? scene.add
              .sprite(0, 0, crateIdleKey(look))
              .setOrigin(0.5, 1)
              .setDepth(2.5)
              .setVisible(false)
          : scene.add
              .image(0, 0, ensureCanvas(scene, key))
              .setOrigin(0.5, isCrateKind(mark.kind) ? 1 : 0.5)
              .setDepth(2.5)
              .setVisible(false);
      return {
        kind: mark.kind,
        byRoad: 'byRoad' in mark && mark.byRoad === true,
        flowering: mark.kind === 'bush' && mark.flowering === true,
        rx: mark.x,
        ry: mark.y,
        hp: spec.hp,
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
        inkW: 0,
        inkH: 0,
        paintedStage: -1,
        paintedRuin: false,
        breaking: false,
        sole: 0,
        mask: null,
        maskW: 0,
        maskH: 0,
        seed: hash(Math.round(mark.x * 10000), Math.round(mark.y * 10000)),
        lean: mark.kind === 'palm' ? mark.lean : undefined,
        bow: mark.kind === 'palm' ? mark.bow : undefined,
        face: mark.kind === 'boat' ? (mark.face ?? 'right') : undefined,
        turn: mark.kind === 'boat' ? (mark.turn ?? 0) : 0,
        firm: firmProp(mark),
        bodyW: mark.w ?? spec.width,
        bodyH: mark.h ?? spec.height,
        seat: trunk ? scene.add.graphics().setDepth(2.51) : null,
        seatSig: '',
      };
    });
  }

  note(): PropRow[] {
    return noteHpAlive(this.props);
  }

  recall(data: unknown): void {
    recallHpAlive(
      this.props,
      data,
      (index) => scenery[this.props[index]!.kind].hp,
    );
    for (const prop of this.props) {
      if (!prop.firm) {
        continue;
      }
      prop.hp = scenery[prop.kind].hp;
      prop.alive = true;
    }
  }

  bind(view: FrameLayout): void {
    this.view = view;
    if (this.props.some((prop) => isCrateKind(prop.kind))) {
      captureCrateSheet(this.scene);
    }
    this.place();
  }

  step(_delta: number): void {
    this.place();
  }

  /** Куст, папоротник, коряга, лодка и ящик — плотный пиксель. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const prop of this.props) {
      const sprite = prop.sprite;
      if (!prop.alive || !sprite || prop.firm) {
        continue;
      }
      const grown = isFoliage(prop.kind);
      const crate = isCrateKind(prop.kind);
      const face = grown
        ? bushBox(prop)
        : crate && prop.paintedW > 0
          ? crateCoverBox(prop)
          : centerBox(prop.x, prop.y, prop.w, prop.h);
      const masked = (grown || crate) && prop.mask;
      const solid = masked
        ? (x: number, y: number) => propOpaque(prop, x, y, crate)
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
   * Куст, папоротник, коряга, лодка и ящик закрывают пехоту.
   * Обломок и куча ящика — тоже: пехота рисуется поверх спрайта только
   * там, где пиксель декора пустой.
   */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const prop of this.props) {
      if (isFoliage(prop.kind)) {
        if (!prop.mask || prop.paintedW < 1) {
          continue;
        }
        const box = bushBox(prop);
        out.push({
          box,
          sole: box.bottom,
          opaque: (x, y) => propOpaque(prop, x, y, false),
        });
        continue;
      }
      if (isCrateKind(prop.kind)) {
        if (!prop.mask || prop.paintedW < 1) {
          continue;
        }
        const box = crateCoverBox(prop);
        out.push({
          box,
          sole: prop.sole,
          opaque: (x, y) => propOpaque(prop, x, y, true),
        });
        continue;
      }
      if (!prop.alive) {
        continue;
      }
      const box = centerBox(prop.x, prop.y, prop.w, prop.h);
      out.push({ box, sole: box.bottom });
    }
    return out;
  }

  /**
   * Куст, папоротник, пальма, коряга и лодка: круг задел плотный пиксель.
   * Пустой край кадра не считается: иначе разрыв у стены берёт крону.
   * Ящик — по центру.
   */
  blast(x: number, y: number): void {
    for (const prop of this.props) {
      if (!prop.alive || prop.firm) {
        continue;
      }
      const hit = isFoliage(prop.kind)
        ? blastHitsFoliage(prop, x, y)
        : Math.hypot(prop.x - x, prop.y - y) <= grenade.blastRadius;
      if (!hit) {
        continue;
      }
      const amount = isFoliage(prop.kind) ? prop.hp : grenade.propHits;
      this.wound(prop, amount, x, y);
    }
    this.bury();
  }

  draw(): void {
    const view = this.view;
    const ordered = this.props
      .filter(
        (prop) => prop.alive || isFoliage(prop.kind) || isCrateKind(prop.kind),
      )
      .sort((a, b) => a.y - b.y);
    this.seatGfx.clear();
    for (const prop of ordered) {
      if (isFoliage(prop.kind)) {
        this.drawFoliage(prop);
        this.paintTrunkSeat(prop);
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
      if (!prop.alive && !isFoliage(prop.kind) && !isCrateKind(prop.kind)) {
        continue;
      }
      if (isCrateKind(prop.kind)) {
        let sole = Math.round(field.y + belowHorizon(prop.ry, field));
        const maxSole = ceiling - 4;
        if (sole > maxSole) {
          sole = maxSole;
        }
        const sheet = crateSheetSize(crateLookOf(prop.kind));
        const w = prop.fixedW ? prop.baseW : (sheet?.w ?? prop.baseW);
        const h = prop.fixedH ? prop.baseH : (sheet?.h ?? prop.baseH);
        prop.sole = sole;
        prop.x = field.x + prop.rx * field.width;
        prop.w = w;
        prop.h = h;
        prop.y = sole - h / 2;
        continue;
      }
      this.placeSnag(prop, field, ceiling);
    }
  }

  private wound(prop: Prop, amount: number, x: number, y: number): void {
    if (!prop.alive || prop.firm) {
      return;
    }
    prop.hp -= amount;
    const killing = prop.hp <= 0;
    if (isCrateKind(prop.kind)) {
      const face = centerBox(prop.x, prop.y, prop.w, prop.h);
      const spot = onFace(face, x, y);
      this.debris.burst(spot.x, spot.y, 'spark', killing, 'field');
    }
    if (shedsWood(prop.kind)) {
      const spot = onFace(bushBox(prop), x, y);
      this.debris.burst(spot.x, spot.y, 'wood', killing, 'field');
    }
    if (!killing) {
      if (!shedsWood(prop.kind)) {
        // Середина кадра — бывший ствол. Искра в точке удара.
        this.sparks.add(x, y, 80, 'chip');
      }
      return;
    }
    prop.alive = false;
    const look = isCrateKind(prop.kind) ? crateLookOf(prop.kind) : null;
    if (look) {
      const sprite = prop.sprite as Phaser.GameObjects.Sprite;
      sprite.setPosition(Math.round(prop.x), Math.round(prop.sole));
      fitCrate(sprite, prop);
      sprite.setVisible(true);
      playCrateBreak(this.scene, sprite, look, prop, () => {
        this.paintCrateRuin(prop, look);
      });
    }
    if (!shedsWood(prop.kind)) {
      this.sparks.add(x, y, 160, 'land');
    }
    const { rx, ry } = fieldBonusAt(
      this.view?.field,
      prop.x,
      prop.y,
      prop.rx,
      prop.ry,
    );
    this.onBreak(prop.score, rx, ry);
  }

  /** Мёртвый ящик остаётся кучей. Куст — листья на земле. */
  private bury(): void {
    this.props = this.props.filter(
      (prop) => prop.alive || isFoliage(prop.kind) || isCrateKind(prop.kind),
    );
  }

  /** Подошва на доле опорного поля. Глубина уменьшает кадр. */
  private placeSnag(prop: Prop, field: Rect, ceiling: number): void {
    let sole = Math.round(field.y + belowHorizon(prop.ry, field));
    let scale = fieldScale(sole, field) * fitScale(field);
    let h = prop.baseH * scale;
    const maxSole = ceiling - 4;
    if (sole > maxSole) {
      sole = maxSole;
      scale = fieldScale(sole, field) * fitScale(field);
      h = prop.baseH * scale;
    }
    prop.sole = sole;
    prop.x =
      field.x + (prop.byRoad ? prop.rx * field.width : yardX(field, prop.rx));
    if (prop.kind === 'boat') {
      const bodyW = Math.max(8, Math.round(prop.baseW * scale));
      const bodyH = Math.max(8, Math.round(prop.baseH * scale));
      const frame = boatFrame(bodyW, bodyH, prop.turn);
      prop.bodyW = bodyW;
      prop.bodyH = bodyH;
      prop.w = frame.w;
      prop.h = frame.h;
      prop.y = sole - frame.h / 2;
      return;
    }
    prop.y = sole - h / 2;
    prop.w = prop.baseW * scale;
    prop.h = h;
  }

  private drawFoliage(prop: Prop): void {
    const sprite = prop.sprite;
    if (!sprite) {
      return;
    }
    const boat = prop.kind === 'boat';
    const w = boat ? prop.bodyW : Math.max(8, Math.round(prop.w));
    const h = boat ? prop.bodyH : Math.max(8, Math.round(prop.h));
    const stage = prop.alive ? stageOf(prop.kind, prop.hp) : 3;
    if (w !== prop.inkW || h !== prop.inkH || stage !== prop.paintedStage) {
      const art = paintGrown(prop, w, h, stage);
      blit(this.scene, prop.key, art);
      sprite.setTexture(prop.key);
      prop.mask = shade(art);
      prop.maskW = art.w;
      prop.maskH = art.h;
      sprite.setDisplaySize(art.w, art.h);
      prop.paintedW = art.w;
      prop.paintedH = art.h;
      prop.inkW = w;
      prop.inkH = h;
      prop.paintedStage = stage;
    }
    sprite.setPosition(Math.round(prop.x), Math.round(prop.y));
    // Куст по подошве, как дом и ящик: ближний низ впереди.
    const depthY = prop.kind === 'bush' ? prop.sole : prop.y;
    sprite.setDepth(2.5 + depthY / 10000);
    sprite.setVisible(true);
  }

  /**
   * Прямой срез ствола закрывает земля картинки.
   * Сажается только кромка у подошвы.
   */
  private paintTrunkSeat(prop: Prop): void {
    const gfx = prop.seat;
    if (!gfx) {
      return;
    }
    const view = this.view;
    const sprite = prop.sprite;
    if (!view || !sprite?.visible) {
      gfx.clear();
      prop.seatSig = '';
      return;
    }
    const bottom = sprite.y + sprite.displayHeight / 2;
    const sig = [
      sprite.x,
      bottom,
      sprite.displayWidth,
      sprite.displayHeight,
      prop.paintedStage,
    ].join(',');
    if (sig === prop.seatSig) {
      return;
    }
    gfx.clear();
    gfx.setDepth(sprite.depth + 0.002);
    const ready = paintSeat(
      gfx,
      this.scene,
      {
        x: sprite.x,
        y: bottom,
        displayWidth: sprite.displayWidth,
        displayHeight: sprite.displayHeight,
        texture: sprite.texture,
      },
      view.field,
      view.track,
      3,
      { left: true, right: true, tuft: true },
      this.at,
      4,
    );
    if (ready) {
      prop.seatSig = sig;
    }
  }

  private drawCrate(prop: Prop): void {
    const sprite = prop.sprite;
    if (!sprite || !isCrateKind(prop.kind)) {
      return;
    }
    const look = crateLookOf(prop.kind);
    if (prop.breaking && crateReady(this.scene, look)) {
      sprite.setPosition(Math.round(prop.x), Math.round(prop.sole));
      fitCrate(sprite, prop);
      sprite.setDepth(2.5 + prop.sole / 10000);
      sprite.setVisible(true);
      return;
    }
    if (!prop.alive) {
      if (!prop.paintedRuin) {
        this.paintCrateRuin(prop, look);
      } else {
        this.placeCrateSprite(prop, sprite);
      }
      return;
    }
    const w = Math.max(8, Math.round(prop.w));
    const h = Math.max(8, Math.round(prop.h));
    const stage = stageOf(prop.kind, prop.hp);
    if (
      w !== prop.paintedW ||
      h !== prop.paintedH ||
      stage !== prop.paintedStage
    ) {
      const art = paintCrate(stage, look);
      if (!art) {
        sprite.setVisible(false);
        return;
      }
      blit(this.scene, prop.key, art);
      sprite.setTexture(prop.key);
      const box = crateBox(prop, art.w, art.h);
      sprite.setDisplaySize(box.w, box.h);
      prop.mask = shade(art);
      prop.maskW = art.w;
      prop.maskH = art.h;
      if (!prop.fixedW && !prop.fixedH) {
        prop.w = art.w;
        prop.h = art.h;
        prop.y = prop.sole - art.h / 2;
      }
      prop.paintedW = box.w;
      prop.paintedH = box.h;
      prop.paintedStage = stage;
      prop.paintedRuin = false;
    }
    this.placeCrateSprite(prop, sprite);
  }

  /** Один раз после ролика: куча остатка, без перерисовки каждый кадр. */
  private paintCrateRuin(prop: Prop, look: CrateLook): void {
    const sprite = prop.sprite;
    if (!sprite || !isCrateKind(prop.kind)) {
      return;
    }
    if (prop.paintedRuin) {
      this.placeCrateSprite(prop, sprite);
      return;
    }
    const art = paintCrateScrap(look);
    if (!art) {
      prop.paintedRuin = true;
      sprite.setVisible(false);
      return;
    }
    blit(this.scene, prop.key, art);
    sprite.setTexture(prop.key);
    const box = crateBox(prop, art.w, art.h);
    sprite.setDisplaySize(box.w, box.h);
    prop.mask = shade(art);
    prop.maskW = art.w;
    prop.maskH = art.h;
    if (!prop.fixedW && !prop.fixedH) {
      prop.w = art.w;
      prop.h = art.h;
      prop.y = prop.sole - art.h / 2;
    }
    prop.paintedW = box.w;
    prop.paintedH = box.h;
    prop.paintedStage = 0;
    prop.paintedRuin = true;
    this.placeCrateSprite(prop, sprite);
  }

  private placeCrateSprite(
    prop: Prop,
    sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite,
  ): void {
    sprite.setPosition(Math.round(prop.x), Math.round(prop.sole));
    fitCrate(sprite, prop);
    sprite.setDepth(2.5 + prop.sole / 10000);
    sprite.setVisible(true);
  }

  /** Прямую подошву закрывает газон картинки. */
  private paintCrateSeats(view: FrameLayout): void {
    for (const prop of this.props) {
      if (!isCrateKind(prop.kind)) {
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

/**
 * Разрыв берёт лист только там, где есть рисунок.
 * Прямоугольник пальмы шире ствола и ниже кроны: пустая клетка
 * дальнее дерево не валит. Радиус тот же, что у вспышки.
 */
function blastHitsFoliage(prop: Prop, x: number, y: number): boolean {
  const box =
    prop.paintedW > 0 && prop.paintedH > 0
      ? bushBox(prop)
      : centerBox(prop.x, prop.y, prop.w, prop.h);
  if (!circleHitsRect(x, y, grenade.blastRadius, box)) {
    return false;
  }
  if (!prop.mask || prop.maskW < 1 || prop.paintedW < 1) {
    return true;
  }
  const radius = grenade.blastRadius;
  const r2 = radius * radius;
  const x0 = Math.floor(x - radius);
  const x1 = Math.ceil(x + radius);
  const y0 = Math.floor(y - radius);
  const y1 = Math.ceil(y + radius);
  for (let py = y0; py <= y1; py += 1) {
    const dy = py + 0.5 - y;
    const dy2 = dy * dy;
    if (dy2 > r2) {
      continue;
    }
    for (let px = x0; px <= x1; px += 1) {
      const dx = px + 0.5 - x;
      if (dx * dx + dy2 > r2) {
        continue;
      }
      if (propOpaque(prop, px + 0.5, py + 0.5, false)) {
        return true;
      }
    }
  }
  return false;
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

function crateCoverBox(prop: Prop): HitBox {
  const w = prop.paintedW;
  const h = prop.paintedH;
  const left = Math.round(prop.x) - w / 2;
  const top = Math.round(prop.sole) - h;
  return {
    left,
    right: left + w,
    top,
    bottom: top + h,
  };
}

function propOpaque(
  prop: Prop,
  x: number,
  y: number,
  anchorBottom: boolean,
): boolean {
  const mask = prop.mask;
  if (!mask || prop.maskW < 1 || prop.maskH < 1 || prop.paintedW < 1) {
    return false;
  }
  const sprite = prop.sprite;
  const displayW = sprite?.displayWidth ?? prop.paintedW;
  const displayH = sprite?.displayHeight ?? prop.paintedH;
  const left = Math.round(prop.x) - displayW / 2;
  const top = anchorBottom
    ? Math.round(prop.sole) - displayH
    : Math.round(prop.y) - displayH / 2;
  const lx = x - left;
  const ly = y - top;
  if (lx < 0 || ly < 0 || lx >= displayW || ly >= displayH) {
    return false;
  }
  const mx =
    prop.maskW === displayW
      ? Math.floor(lx)
      : Math.floor((lx / displayW) * prop.maskW);
  const my =
    prop.maskH === displayH
      ? Math.floor(ly)
      : Math.floor((ly / displayH) * prop.maskH);
  if (mx < 0 || my < 0 || mx >= prop.maskW || my >= prop.maskH) {
    return false;
  }
  return mask[my * prop.maskW + mx] === 1;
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

function paintGrown(prop: Prop, w: number, h: number, stage: number): Pix {
  if (prop.kind === 'palm') {
    return paintPalm(w, h, stage, prop.seed, prop.lean, prop.bow ?? 1);
  }
  if (prop.kind === 'fern') {
    return paintFern(w, h, stage, prop.seed);
  }
  if (prop.kind === 'snag') {
    return paintSnag(w, h, stage, prop.seed);
  }
  if (prop.kind === 'log') {
    return paintLog(w, h, stage, prop.seed);
  }
  if (prop.kind === 'stick') {
    return paintStick(w, h, stage, prop.seed);
  }
  if (prop.kind === 'boat') {
    return paintBoat(w, h, stage, prop.seed, prop.face ?? 'right', prop.turn);
  }
  return paintBush(w, h, stage, prop.flowering);
}

function isFoliage(kind: PropKind): boolean {
  return (
    kind === 'bush' ||
    kind === 'fern' ||
    kind === 'palm' ||
    kind === 'snag' ||
    kind === 'log' ||
    kind === 'stick' ||
    kind === 'boat'
  );
}

/** Щепа с места удара. Лодка на песке, коряга и слом — в воде. */
function shedsWood(kind: PropKind): boolean {
  return kind === 'boat' || inWater(kind);
}

function inWater(kind: PropKind): boolean {
  return kind === 'snag' || kind === 'log' || kind === 'stick';
}

function stageOf(kind: PropKind, hp: number): number {
  const spec = scenery[kind];
  const lost = spec.hp - hp;
  if (lost <= 0) {
    return 0;
  }
  return Math.min(spec.stages - 1, Math.ceil(lost / (spec.hp / spec.stages)));
}
