import Phaser from 'phaser';
import type { GroundAt } from '../../ground';
import { circleHitsRect, type HitBox } from '../../hit';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import { grenade } from '../../constants';
import { type HpPhase } from '../../fieldSnapshot';
import { fitScale, yardX, type FrameLayout } from '../../layout';
import { blit, ensureCanvas } from '../blit';
import { Debris, onFace, type DebrisKind } from '../debris';
import { seatGap } from '../fieldOrder';
import { paintSeat } from '../seat';
import { fieldBonusAt } from '../sheetBreak';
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
  spawnFacadeCollapseDust,
  tickDust,
  type DustPuff,
} from './dust';
import { easeIn, sinkArt } from './mask';

export type DomeMark = {
  x: number;
  y: number;
  radius?: number;
};

type Phase = 'up' | 'collapse' | 'scrap' | 'down';

export type DomeUnit<M extends DomeMark> = {
  root: Phaser.GameObjects.Container;
  /** Земля подошвы. Чуть выше своего купола. */
  seat: Phaser.GameObjects.Graphics;
  image: Phaser.GameObjects.Image;
  scrap: Phaser.GameObjects.Image;
  key: string;
  scrapKey: string;
  id: number;
  mark: M;
  ground: number;
  r: number;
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
};

export type DomeFacadeSpec<M extends DomeMark> = {
  idPrefix: string;
  blasts: number;
  breakScore: number;
  collapseMs: number;
  radius: number;
  scrap: number;
  debrisKind: DebrisKind;
  rootDepth: number;
  dustDepth: number;
  paintDome: (r: number, stage: number) => Pix;
  paintScrapPile: (w: number, h: number) => Pix;
  onScrap?: (unit: DomeUnit<M>) => void;
  onDraw?: () => void;
  onStep?: (delta: number) => void;
};

/**
 * Купол на поле: кирпичная печь. Те же фазы, что у фасада,
 * но попадание — дуга и подошва.
 * Посадка чуть выше своего купола. Ближний объект её закрывает.
 */
export class DomeFacadeBuildings<M extends DomeMark> {
  private readonly units: DomeUnit<M>[];
  private puffs: DustPuff[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly dustGfx: Phaser.GameObjects.Graphics;
  private readonly debris: Debris;
  private readonly at: GroundAt;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;
  private readonly spec: DomeFacadeSpec<M>;

  constructor(
    scene: Phaser.Scene,
    marks: readonly M[],
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
    spec: DomeFacadeSpec<M>,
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
      const root = scene.add.container(0, 0).setDepth(spec.rootDepth);
      root.add(scrap);
      root.add(image);
      const seat = scene.add.graphics().setDepth(spec.rootDepth + seatGap);
      return {
        root,
        seat,
        image,
        scrap,
        key,
        scrapKey,
        id: index,
        mark,
        ground: 0,
        r: 0,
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
      const radius = unit.mark.radius ?? this.spec.radius;
      const r = Math.max(8, Math.round(radius * fitScale(field)));
      const w = r * 2 + 1;
      const h = r + 3;
      const resized = w !== unit.w || h !== unit.h;
      const cx = field.x + Math.round(yardX(field, unit.mark.x));
      const ground = field.y + Math.round(unit.mark.y * field.height);
      unit.ground = ground;
      unit.r = r;
      unit.root.setPosition(cx, ground + 3);
      unit.seat.setDepth(unit.root.depth + seatGap);
      if (resized) {
        unit.w = w;
        unit.h = h;
      }
      if (unit.phase === 'scrap') {
        if (!unit.art) {
          this.paintStanding(unit);
        }
        this.paintScrap(unit);
        unit.image.setVisible(false);
        unit.scrap.setVisible(true);
        this.spec.onScrap?.(unit);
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
      if (unit.phase !== 'up' || unit.r < 1) {
        continue;
      }
      out.push(
        shotFace(
          unit.root,
          domeBounds(unit),
          (x, y) => domeSolid(unit, x, y),
          (x, y) => {
            this.wound(unit, amount, x, y, false);
          },
        ),
      );
    }
    return out;
  }

  shields(): Cover[] {
    const out: Cover[] = [];
    for (const unit of this.units) {
      if (unit.phase !== 'up' || unit.r < 1) {
        continue;
      }
      const box = domeBounds(unit);
      out.push({ box, sole: box.bottom });
    }
    return out;
  }

  blast(x: number, y: number): void {
    for (const unit of this.units) {
      if (unit.phase !== 'up' || unit.r < 1 || !blastHitsDome(x, y, unit)) {
        continue;
      }
      this.wound(unit, grenade.propHits, x, y, true);
    }
  }

  draw(): void {
    drawDustClouds(this.dustGfx, this.puffs);
    this.spec.onDraw?.();
  }

  fallRoot(
    sink: (index: number, root: Phaser.GameObjects.Container) => void,
  ): void {
    fallStanding(this.units, sink);
    this.refreshSeats();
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
        2,
      );
    }
  }

  private wound(
    unit: DomeUnit<M>,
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
    unit: DomeUnit<M>,
    x: number,
    y: number,
    heavy: boolean,
    collapse: boolean,
  ): void {
    const face = domeBounds(unit);
    const spot = onFace(face, x, y);
    this.debris.burst(
      spot.x,
      spot.y,
      this.spec.debrisKind,
      heavy || collapse,
      'field',
    );
    if (!collapse) {
      return;
    }
    for (const along of [0.18, 0.5, 0.88]) {
      const py = face.top + (face.bottom - face.top) * along;
      if (Math.abs(py - spot.y) < 8) {
        continue;
      }
      this.debris.burst(unit.root.x, py, this.spec.debrisKind, false, 'field');
    }
  }

  private beginCollapse(unit: DomeUnit<M>): void {
    unit.phase = 'collapse';
    unit.stage = this.spec.blasts - 1;
    unit.collapse = 0;
    unit.clock = 0;
    unit.dust = 0;
    unit.image.x = 0;
    unit.image.y = 0;
    this.paintStanding(unit);
    this.paintScrap(unit);
    unit.scrap.setVisible(true);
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

  private advance(unit: DomeUnit<M>, delta: number): void {
    advanceCollapse(
      unit,
      delta,
      this.spec.collapseMs,
      0.018,
      () => {
        this.sink(unit);
      },
      () => {
        this.spawnDust(unit);
      },
      () => {
        unit.scrap.setVisible(true);
        this.spec.onScrap?.(unit);
        this.refreshSeats();
      },
    );
  }

  private sink(unit: DomeUnit<M>): void {
    if (!unit.art) {
      return;
    }
    const drop = Math.round(easeIn(Math.min(1, unit.collapse)) * unit.h);
    blit(this.scene, unit.key, sinkArt(unit.art, drop));
    unit.image.setTexture(unit.key);
    unit.image.setDisplaySize(unit.w, unit.h);
  }

  private paintStanding(unit: DomeUnit<M>): void {
    if (unit.w < 1 || unit.h < 1) {
      return;
    }
    const art = this.spec.paintDome(unit.r, unit.stage);
    unit.art = art;
    blit(this.scene, unit.key, art);
    unit.image.setTexture(unit.key);
    unit.image.setDisplaySize(unit.w, unit.h);
    unit.image.setVisible(true);
  }

  private paintScrap(unit: DomeUnit<M>): void {
    const h = Math.max(8, Math.round(unit.h * this.spec.scrap));
    const art = this.spec.paintScrapPile(unit.w, h);
    blit(this.scene, unit.scrapKey, art);
    unit.scrap.setTexture(unit.scrapKey);
    unit.scrap.setDisplaySize(unit.w, h);
  }

  private spawnDust(unit: DomeUnit<M>): void {
    const half = unit.r * 0.92;
    const left = unit.root.x - half;
    const right = unit.root.x + half;
    spawnFacadeCollapseDust(this.puffs, left, right, unit.root.y, unit.w);
  }

  private refreshSeats(): void {
    if (this.view) {
      this.paintSeats(this.view);
    }
  }
}

function domeSolid<M extends DomeMark>(
  unit: DomeUnit<M>,
  x: number,
  y: number,
): boolean {
  const cx = unit.root.x;
  const half = unit.r * 0.92;
  const dx = x - cx;
  const dy = y - unit.ground;
  if (dy <= 0 && dx * dx + dy * dy <= unit.r * unit.r) {
    return true;
  }
  return (
    x >= cx - half && x <= cx + half && y >= unit.ground && y <= unit.ground + 2
  );
}

function blastHitsDome<M extends DomeMark>(
  x: number,
  y: number,
  unit: DomeUnit<M>,
): boolean {
  const cx = unit.root.x;
  const dx = x - cx;
  const dy = y - unit.ground;
  if (dy <= 0) {
    return Math.hypot(dx, dy) <= unit.r + grenade.blastRadius;
  }
  const half = unit.r * 0.92;
  return circleHitsRect(x, y, grenade.blastRadius, {
    left: cx - half,
    right: cx + half,
    top: unit.ground,
    bottom: unit.ground + 2,
  });
}

function domeBounds<M extends DomeMark>(unit: DomeUnit<M>): HitBox {
  return {
    left: unit.root.x - unit.r,
    right: unit.root.x + unit.r,
    top: unit.ground - unit.r,
    bottom: unit.ground + 2,
  };
}
