import Phaser from 'phaser';
import type { GroundAt } from '../../ground';
import { circleHitsRect, type HitBox } from '../../combat';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import { grenade } from '../../constants';
import { palette } from '../../palette';
import { readNum, readRecord, type HpPhase } from '../../fieldSnapshot';
import { fitScale, type FrameLayout } from '../../layout';
import { blit, ensureCanvas } from '../blit';
import { Debris, onFace, type DebrisKind } from '../debris';
import { paintSeat } from '../seat';
import { fieldBonusAt } from '../sheetBreak';
import { Pix } from '../pix';
import { woundStage } from '../woundStage';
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
};

type Phase = 'up' | 'collapse' | 'scrap' | 'down';

export type DomeUnit<M extends DomeMark> = {
  root: Phaser.GameObjects.Container;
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
  flash: number;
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
  seatDepth: number;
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
 */
export class DomeFacadeBuildings<M extends DomeMark> {
  private readonly units: DomeUnit<M>[];
  private puffs: DustPuff[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly seatGfx: Phaser.GameObjects.Graphics;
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
      const root = scene.add.container(0, 0).setDepth(spec.rootDepth);
      root.add(scrap);
      root.add(image);
      return {
        root,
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
        flash: 0,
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
      const r = Math.max(8, Math.round(this.spec.radius * fitScale(field)));
      const w = r * 2 + 1;
      const h = r + 3;
      const resized = w !== unit.w || h !== unit.h;
      const cx = field.x + Math.round(unit.mark.x * field.width);
      const ground = field.y + Math.round(unit.mark.y * field.height);
      unit.ground = ground;
      unit.r = r;
      unit.root.setPosition(cx, ground + 3);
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
    this.units.forEach((unit, index) => {
      if (unit.phase !== 'up') {
        return;
      }
      unit.phase = 'down';
      sink(index, unit.root);
    });
    this.refreshSeats();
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
    unit.clock += delta;
    unit.collapse += delta / this.spec.collapseMs;
    unit.dust += delta;
    const t = Math.min(1, unit.collapse);
    const amp = Math.max(1, Math.round(unit.w * 0.018));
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
    unit.scrap.setVisible(true);
    this.spec.onScrap?.(unit);
    this.refreshSeats();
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
