import Phaser from 'phaser';
import type { GroundAt } from '../../ground';
import { grenade } from '../../constants';
import { palette } from '../../palette';
import { readNum, readRecord, type HpPhase } from '../../fieldSnapshot';
import { circleHitsRect } from '../../combat';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import { belowHorizon, type FrameLayout } from '../../layout';
import { blit, ensureCanvas } from '../blit';
import type { Rect } from '../../layout';
import { buildingBox } from '../buildings';
import { fieldBonusAt } from '../sheetBreak';
import { Debris, onFace, type DebrisKind } from '../debris';
import { paintSeat } from '../seat';
import { Pix } from '../pix';
import { woundStage } from '../woundStage';
import {
  drawDustClouds,
  spawnPlinthDust,
  tickDust,
  type DustPuff,
} from './dust';
import {
  easeIn,
  facadeBox,
  maskOpaque,
  plinthBand,
  shade,
  sinkArt,
} from './mask';

export type RectFacadeMark = {
  x: number;
  y: number;
  w: number;
  h: number;
};

type Phase = 'up' | 'collapse' | 'scrap' | 'down';

export type RectFacadeUnit<M extends RectFacadeMark> = {
  root: Phaser.GameObjects.Container;
  image: Phaser.GameObjects.Image;
  scrap: Phaser.GameObjects.Image;
  key: string;
  scrapKey: string;
  id: number;
  mark: M;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  flash: number;
  stage: number;
  phase: Phase;
  collapse: number;
  clock: number;
  dust: number;
  art: Pix | null;
  mask: Uint8Array | null;
};

export type RectFacadeSpec<M extends RectFacadeMark> = {
  idPrefix: string;
  blasts: number;
  breakScore: number;
  collapseMs: number;
  remains: number;
  debrisKind: DebrisKind;
  seatDepth: number;
  dustDepth: number;
  paintFrame: (mark: M, w: number, h: number, stage: number) => Pix | null;
  paintRemains: (art: Pix) => Pix;
  remainsHeight: (h: number) => number;
  /** Перед раскладкой одной единицы — лист ангара и т.п. */
  beforeUnitPlace?: (scene: Phaser.Scene, mark: M) => void;
  /** Иначе buildingBox по w/h/y марки. */
  layoutBox?: (mark: M, field: Rect) => { w: number; h: number };
  /** Иначе фиксированный debrisKind. */
  debrisAt?: (mark: M, unit: RectFacadeUnit<M>, worldY: number) => DebrisKind;
  sprayHeights?: readonly number[];
  wobbleAmp?: number;
  /** Доля смещения вниз при обрушении. Иначе remains. */
  sinkDrop?: (mark: M, h: number, collapseT: number) => number;
  /** Своя отрисовка лома вместо paintRemains. */
  paintScrapCustom?: (unit: RectFacadeUnit<M>) => void;
  hideScrapOnCollapseBegin?: (mark: M) => boolean;
  paintScrapOnAdvance?: (mark: M) => boolean;
  /** Фаза scrap: огонь на ломе. */
  onScrap?: (unit: RectFacadeUnit<M>) => void;
  onDraw?: () => void;
  onStep?: (delta: number) => void;
  dustSpawn?: (
    puffs: DustPuff[],
    left: number,
    right: number,
    bottom: number,
    width: number,
  ) => void;
};

/**
 * Прямоугольный фасад: трещины, обрушение, низкий остов, пыль у цоколя.
 * Арка, лестница, статуя и дома с тем же циклом стоят на этом каркасе.
 */
export class RectFacadeBuildings<M extends RectFacadeMark> {
  private readonly units: RectFacadeUnit<M>[];
  private puffs: DustPuff[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly seatGfx: Phaser.GameObjects.Graphics;
  private readonly dustGfx: Phaser.GameObjects.Graphics;
  private readonly debris: Debris;
  private readonly at: GroundAt;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;
  private readonly spec: RectFacadeSpec<M>;

  constructor(
    scene: Phaser.Scene,
    marks: readonly M[],
    field: Phaser.GameObjects.Container,
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
    spec: RectFacadeSpec<M>,
  ) {
    this.scene = scene;
    this.at = at;
    this.debris = debris;
    this.onBreak = onBreak;
    this.spec = spec;
    this.seatGfx = scene.add.graphics().setDepth(spec.seatDepth);
    this.dustGfx = scene.add.graphics().setDepth(spec.dustDepth);
    const maxHp = spec.blasts * grenade.propHits;
    this.units = marks.map((mark, index) => {
      const key = ensureCanvas(scene, `${spec.idPrefix}-${index}`);
      const scrapKey = ensureCanvas(scene, `${spec.idPrefix}-scrap-${index}`);
      const image = scene.add
        .image(0, 0, key)
        .setOrigin(0.5, 1)
        .setVisible(false);
      const scrap = scene.add
        .image(0, 0, scrapKey)
        .setOrigin(0.5, 1)
        .setVisible(false);
      const root = scene.add.container(0, 0);
      root.add(scrap);
      root.add(image);
      field.add(root);
      return {
        root,
        image,
        scrap,
        key,
        scrapKey,
        id: index,
        mark,
        w: 0,
        h: 0,
        hp: maxHp,
        maxHp,
        flash: 0,
        stage: 0,
        phase: 'up',
        collapse: 0,
        clock: 0,
        dust: 0,
        art: null,
        mask: null,
      };
    });
  }

  note(): HpPhase[] {
    return this.units.map((unit) => ({
      hp: unit.hp,
      phase:
        unit.phase === 'down' ? 'down' : unit.phase === 'up' ? 'up' : 'scrap',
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
      const phase = row.phase;
      if (phase === 'down') {
        unit.phase = 'down';
        unit.hp = 0;
        return;
      }
      if (phase === 'scrap') {
        unit.phase = 'scrap';
        unit.hp = 0;
        unit.stage = this.spec.blasts - 1;
        return;
      }
      if (phase !== 'up') {
        return;
      }
      const hp = readNum(row.hp);
      if (hp === null) {
        return;
      }
      unit.phase = 'up';
      unit.hp = Math.min(unit.maxHp, Math.max(0, hp));
      unit.stage = woundStage(unit.hp, unit.maxHp, this.spec.blasts);
    });
  }

  place(view: FrameLayout): void {
    this.view = view;
    const field = view.field;
    for (const unit of this.units) {
      if (unit.phase === 'down') {
        continue;
      }
      this.spec.beforeUnitPlace?.(this.scene, unit.mark);
      const box = this.spec.layoutBox
        ? this.spec.layoutBox(unit.mark, field)
        : buildingBox(unit.mark.w, unit.mark.h, unit.mark.y, field);
      const resized = box.w !== unit.w || box.h !== unit.h;
      unit.root.setPosition(
        field.x + unit.mark.x * field.width,
        field.y + belowHorizon(unit.mark.y, field),
      );
      if (resized) {
        unit.w = box.w;
        unit.h = box.h;
      }
      if (unit.phase === 'scrap') {
        if (!unit.art) {
          this.paintStanding(unit);
        }
        this.paintScrap(unit);
        unit.image.setVisible(false);
        if (!this.spec.paintScrapCustom) {
          unit.scrap.setVisible(unit.art !== null);
        }
        if (unit.art) {
          this.spec.onScrap?.(unit);
        }
      } else {
        if (unit.phase === 'up' && (resized || !unit.image.visible)) {
          this.paintStanding(unit);
        }
        if (unit.phase === 'collapse' && resized) {
          this.paintStanding(unit);
        }
        if (unit.phase === 'collapse' && resized) {
          this.paintScrap(unit);
        }
        if (unit.phase === 'collapse' && unit.art) {
          this.sink(unit);
        }
      }
      if (unit.phase === 'up') {
        unit.image.x = 0;
        unit.image.y = 0;
      }
    }
    this.paintSeats(view);
  }

  step(delta: number): void {
    for (const unit of this.units) {
      unit.flash = Math.max(0, unit.flash - delta);
      if (unit.phase === 'up' || unit.phase === 'collapse') {
        if (unit.flash > 0) {
          unit.image.setTint(palette.ink);
        } else {
          unit.image.clearTint();
        }
      }
      if (unit.phase === 'collapse') {
        this.advance(unit, delta);
      }
    }
    this.puffs = tickDust(this.puffs, delta);
    this.spec.onStep?.(delta);
  }

  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const unit of this.units) {
      if (unit.phase !== 'up' || unit.w < 1) {
        continue;
      }
      const face = facadeBox(unit.root.x, unit.root.y, unit.w, unit.h);
      const solid = unit.mask
        ? (x: number, y: number) =>
            maskOpaque(
              unit.mask,
              unit.root.x,
              unit.root.y,
              unit.w,
              unit.h,
              x,
              y,
            )
        : () => true;
      out.push(
        shotFace(unit.root, face, solid, (x, y) => {
          this.wound(unit, amount, x, y, false);
        }),
      );
    }
    return out;
  }

  shields(): Cover[] {
    const out: Cover[] = [];
    for (const unit of this.units) {
      if (unit.phase !== 'up' || unit.w < 1 || !unit.mask) {
        continue;
      }
      const box = facadeBox(unit.root.x, unit.root.y, unit.w, unit.h);
      out.push({
        box,
        sole: box.bottom,
        opaque: (x: number, y: number) =>
          maskOpaque(unit.mask, unit.root.x, unit.root.y, unit.w, unit.h, x, y),
      });
    }
    return out;
  }

  blast(x: number, y: number): void {
    for (const unit of this.units) {
      if (
        unit.phase !== 'up' ||
        unit.w < 1 ||
        !circleHitsRect(
          x,
          y,
          grenade.blastRadius,
          facadeBox(unit.root.x, unit.root.y, unit.w, unit.h),
        )
      ) {
        continue;
      }
      this.wound(unit, grenade.propHits, x, y, true);
    }
  }

  draw(): void {
    drawDustClouds(this.dustGfx, this.puffs);
    this.spec.onDraw?.();
  }

  private paintSeats(view: FrameLayout): void {
    this.seatGfx.clear();
    for (const unit of this.units) {
      if (unit.phase === 'down' || unit.phase === 'collapse') {
        continue;
      }
      const image = unit.phase === 'scrap' ? unit.scrap : unit.image;
      if (!image.visible) {
        continue;
      }
      paintSeat(
        this.seatGfx,
        this.scene,
        {
          x: unit.root.x,
          y: unit.root.y,
          displayWidth: image.displayWidth,
          displayHeight: image.displayHeight,
          texture: image.texture,
        },
        view.field,
        view.track,
        3,
        { left: true, right: true, tuft: true },
        this.at,
      );
    }
  }

  private wound(
    unit: RectFacadeUnit<M>,
    amount: number,
    x: number,
    y: number,
    heavy: boolean,
  ): void {
    if (unit.phase !== 'up' || amount <= 0) {
      return;
    }
    unit.hp -= amount;
    unit.flash = 80;
    const killing = unit.hp <= 0;
    this.spray(unit, x, y, heavy, killing);
    if (killing) {
      this.beginCollapse(unit);
      return;
    }
    const stage = woundStage(unit.hp, unit.maxHp, this.spec.blasts);
    if (stage === unit.stage) {
      return;
    }
    unit.stage = stage;
    this.paintStanding(unit);
  }

  private spray(
    unit: RectFacadeUnit<M>,
    x: number,
    y: number,
    heavy: boolean,
    collapse: boolean,
  ): void {
    const face = facadeBox(unit.root.x, unit.root.y, unit.w, unit.h);
    const spot = onFace(face, x, y);
    const kind =
      this.spec.debrisAt?.(unit.mark, unit, spot.y) ?? this.spec.debrisKind;
    this.debris.burst(spot.x, spot.y, kind, heavy || collapse, 'field');
    if (!collapse) {
      return;
    }
    const mid = (face.left + face.right) / 2;
    const bands = this.spec.sprayHeights ?? [0.2, 0.55, 0.85];
    for (const along of bands) {
      const py = face.top + unit.h * along;
      if (Math.abs(py - spot.y) < 8) {
        continue;
      }
      const chip =
        this.spec.debrisAt?.(unit.mark, unit, py) ?? this.spec.debrisKind;
      this.debris.burst(mid, py, chip, false, 'field');
    }
  }

  private beginCollapse(unit: RectFacadeUnit<M>): void {
    unit.phase = 'collapse';
    unit.stage = this.spec.blasts - 1;
    unit.collapse = 0;
    unit.clock = 0;
    unit.dust = 0;
    unit.image.x = 0;
    unit.image.y = 0;
    this.paintStanding(unit);
    this.paintScrap(unit);
    const hideScrap = this.spec.hideScrapOnCollapseBegin?.(unit.mark) ?? true;
    unit.scrap.setVisible(!hideScrap);
    const x = unit.root.x;
    const y = unit.root.y - unit.h * 0.45;
    const { rx, ry } = fieldBonusAt(
      this.view?.field,
      x,
      y,
      unit.mark.x,
      unit.mark.y,
    );
    this.onBreak(this.spec.breakScore, rx, ry);
    this.spawnDust(unit);
    this.refreshSeats();
  }

  private advance(unit: RectFacadeUnit<M>, delta: number): void {
    unit.clock += delta;
    unit.collapse += delta / this.spec.collapseMs;
    unit.dust += delta;
    const t = Math.min(1, unit.collapse);
    const wobble = this.spec.wobbleAmp ?? 0.016;
    const amp = Math.max(1, Math.round(unit.w * wobble));
    const fade = 1 - easeIn(t);
    unit.image.x = Math.round(Math.sin(unit.clock * 0.046) * amp * fade);
    unit.image.y = Math.round(
      Math.sin(unit.clock * 0.037) * Math.max(1, amp * 0.5) * fade,
    );
    this.sink(unit);
    while (unit.dust >= 100) {
      unit.dust -= 100;
      this.spawnDust(unit);
    }
    if (unit.collapse < 1) {
      return;
    }
    unit.phase = 'scrap';
    unit.image.clearTint();
    unit.image.setVisible(false);
    unit.image.x = 0;
    unit.image.y = 0;
    const repaintScrap =
      this.spec.paintScrapOnAdvance === undefined
        ? true
        : this.spec.paintScrapOnAdvance(unit.mark);
    if (repaintScrap) {
      this.paintScrap(unit);
    }
    unit.scrap.setVisible(true);
    this.spec.onScrap?.(unit);
    this.refreshSeats();
  }

  private sink(unit: RectFacadeUnit<M>): void {
    if (!unit.art) {
      return;
    }
    const t = easeIn(Math.min(1, unit.collapse));
    const drop = this.spec.sinkDrop
      ? this.spec.sinkDrop(unit.mark, unit.h, t)
      : Math.round(t * Math.round(unit.h * (1 - this.spec.remains)));
    blit(this.scene, unit.key, sinkArt(unit.art, drop));
    unit.image.setTexture(unit.key);
    unit.image.setDisplaySize(unit.w, unit.h);
  }

  private paintStanding(unit: RectFacadeUnit<M>): void {
    if (unit.w < 1 || unit.h < 1) {
      return;
    }
    const art = this.spec.paintFrame(unit.mark, unit.w, unit.h, unit.stage);
    if (!art) {
      unit.art = null;
      unit.mask = null;
      unit.image.setVisible(false);
      return;
    }
    unit.art = art;
    unit.mask = shade(art);
    blit(this.scene, unit.key, art);
    unit.image.setTexture(unit.key);
    unit.image.setDisplaySize(unit.w, unit.h);
    unit.image.setVisible(true);
  }

  private paintScrap(unit: RectFacadeUnit<M>): void {
    if (this.spec.paintScrapCustom) {
      this.spec.paintScrapCustom(unit);
      return;
    }
    if (!unit.art) {
      unit.scrap.setVisible(false);
      return;
    }
    const art = this.spec.paintRemains(unit.art);
    blit(this.scene, unit.scrapKey, art);
    unit.scrap.setTexture(unit.scrapKey);
    unit.scrap.setDisplaySize(unit.w, this.spec.remainsHeight(unit.h));
    unit.scrap.setVisible(true);
  }

  private spawnDust(unit: RectFacadeUnit<M>): void {
    const band = plinthBand(unit.root.x, unit.root.y, unit.w);
    if (this.spec.dustSpawn) {
      this.spec.dustSpawn(
        this.puffs,
        band.left,
        band.right,
        band.bottom,
        unit.w,
      );
      return;
    }
    spawnPlinthDust(this.puffs, band.left, band.right, band.bottom, unit.w);
  }

  private refreshSeats(): void {
    if (this.view) {
      this.paintSeats(this.view);
    }
  }

  /** Победа по пустой полоске: дом уходит под экран. */
  fallRoot(
    sink: (index: number, root: Phaser.GameObjects.Container) => void,
  ): void {
    this.units.forEach((unit, index) => {
      if (unit.phase !== 'up') {
        return;
      }
      unit.phase = 'down';
      sink(index, unit.root);
    });
    this.refreshSeats();
  }
}
