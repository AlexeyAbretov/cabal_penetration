import Phaser from 'phaser';
import type { GroundAt } from '../../ground';
import { grenade } from '../../constants';
import { circleHitsRect } from '../../hit';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import { belowHorizon, type FrameLayout, type Rect } from '../../layout';
import { type HpPhase } from '../../fieldSnapshot';
import { blit, ensureCanvas } from '../blit';
import { buildingBox } from '../buildings';
import { fieldBonusAt } from '../sheetBreak';
import { Debris, onFace, type DebrisKind } from '../debris';
import { orderByFoot, seatGap } from '../fieldOrder';
import { paintSeat } from '../seat';
import { Pix } from '../pix';
import {
  advanceCollapse,
  applyWound,
  fallStanding,
  notePhases,
  recallPhases,
} from './phase';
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
  /** left — x левый край фасада, не середина. */
  pin?: 'left';
};

type Phase = 'up' | 'collapse' | 'scrap' | 'down';

export type RectFacadeUnit<M extends RectFacadeMark> = {
  root: Phaser.GameObjects.Container;
  /** Земля подошвы. Сразу за фасадом. */
  seat: Phaser.GameObjects.Graphics;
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
  dustDepth: number;
  /**
   * Глубина корня на сцене. Корень вынимается из контейнера поля,
   * чтобы встать в один ряд с кустами. Нет числа — дом остаётся в поле.
   */
  sceneDepth?: (mark: M, sole: number) => number | undefined;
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
 * Посадка сразу за своим фасадом. Ближний объект её закрывает.
 */
export class RectFacadeBuildings<M extends RectFacadeMark> {
  private readonly units: RectFacadeUnit<M>[];
  private puffs: DustPuff[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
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
      const seat = scene.add.graphics();
      field.add(root);
      field.add(seat);
      return {
        root,
        seat,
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
    return notePhases(this.units);
  }

  recall(data: unknown): void {
    recallPhases(this.units, data, this.spec.blasts);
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
      const span = unit.mark.pin === 'left' ? box.w / 2 : 0;
      unit.root.setPosition(
        field.x + unit.mark.x * field.width + span,
        field.y + belowHorizon(unit.mark.y, field),
      );
      this.lift(unit);
      this.plantSeat(unit);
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
    this.liftBands();
    this.paintSeats(view);
  }

  /** Ближняя подошва выше дальнего куста. Полоса та же, что у кустов. */
  private lift(unit: RectFacadeUnit<M>): void {
    const depth = this.spec.sceneDepth?.(unit.mark, unit.root.y);
    if (depth === undefined) {
      return;
    }
    this.toScene(unit.root);
    this.toScene(unit.seat);
    unit.root.setDepth(depth);
    unit.seat.setDepth(depth + seatGap);
  }

  /** В поле посадка идёт списком. На сцене её уже поставил lift. */
  private plantSeat(unit: RectFacadeUnit<M>): void {
    if (this.spec.sceneDepth?.(unit.mark, unit.root.y) !== undefined) {
      return;
    }
    orderByFoot(unit.root, unit.root.y, unit.seat);
  }

  private toScene(child: Phaser.GameObjects.GameObject): void {
    const parent = child.parentContainer;
    if (!parent) {
      return;
    }
    parent.remove(child);
    this.scene.add.existing(child);
  }

  private liftBands(): void {
    let dust = this.spec.dustDepth;
    for (const unit of this.units) {
      if (unit.phase === 'down') {
        continue;
      }
      const depth = this.spec.sceneDepth?.(unit.mark, unit.root.y);
      if (depth === undefined) {
        continue;
      }
      dust = Math.max(dust, depth + 0.0004);
    }
    this.dustGfx.setDepth(dust);
  }

  step(delta: number): void {
    for (const unit of this.units) {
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
    for (const unit of this.units) {
      const gfx = unit.seat;
      gfx.clear();
      if (unit.phase === 'down' || unit.phase === 'collapse') {
        continue;
      }
      const image = unit.phase === 'scrap' ? unit.scrap : unit.image;
      if (!image.visible) {
        continue;
      }
      paintSeat(
        gfx,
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
    applyWound(
      unit,
      amount,
      this.spec.blasts,
      (killing) => {
        this.spray(unit, x, y, heavy, killing);
      },
      () => {
        this.beginCollapse(unit);
      },
      () => {
        this.paintStanding(unit);
      },
    );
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
    advanceCollapse(
      unit,
      delta,
      this.spec.collapseMs,
      this.spec.wobbleAmp ?? 0.016,
      () => {
        this.sink(unit);
      },
      () => {
        this.spawnDust(unit);
      },
      () => {
        const repaint =
          this.spec.paintScrapOnAdvance === undefined
            ? true
            : this.spec.paintScrapOnAdvance(unit.mark);
        if (repaint) {
          this.paintScrap(unit);
        }
        unit.scrap.setVisible(true);
        this.spec.onScrap?.(unit);
        this.refreshSeats();
      },
    );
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
    fallStanding(this.units, sink);
    this.refreshSeats();
  }
}
