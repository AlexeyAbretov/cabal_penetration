import Phaser from 'phaser';
import {
  centerBox,
  circleHitsRect,
  flightSample,
  type FlightArrival,
  type FlightBlock,
  type HitBox,
} from '../combat';
import { frame, grenade, tankShell, tracked } from '../constants';
import { ejectCasing } from '../casing';
import { scaleHp } from '../difficulty';
import { readNum, readRecord } from '../fieldSnapshot';
import { pointHidden, shotFace, type Cover, type ShotFace } from '../cover';
import {
  belowHorizon,
  fieldShare,
  soldierBodyY,
  type FrameLayout,
} from '../layout';
import { palette } from '../palette';
import {
  tankBurst,
  tankFire,
  tankShellImage,
  tankWalk,
  tankWreck,
} from '../tankSheet';
import type { TankGroup, Wait } from '../wave';
import { jetDeathBlast } from './jetBlast';
import { SheetBurn } from './sheetBurn';
import { TankExhaust } from './tankExhaust';
import type { Debris } from './debris';

type Hull = {
  id: number;
  alive: boolean;
  hp: number;
  score: number;
  heading: -1 | 1;
  lane: number;
  rx: number;
  /** Пройденная доля ширины с прошлого выстрела, только на экране. */
  since: number;
  /** run — кадры хода. aim — кадр с повёрнутой башней, танк стоит. */
  phase: 'run' | 'aim';
  aimT: number;
  /** Один снаряд за паузу aim; сброс при входе в aim. */
  aimShot: boolean;
  anim: number;
  muzzle: number;
  x: number;
  y: number;
};

type Shell = {
  elapsed: number;
  travelMs: number;
  fromX: number;
  fromY: number;
  aimX: number;
  image: Phaser.GameObjects.Image;
};

type Pocket = {
  group: TankGroup;
  sent: number;
  nextAt: number;
  primed: boolean;
};

type Ink = { x0: number; y0: number; x1: number; y1: number };

type Wreck = {
  id: number;
  heading: -1 | 1;
  rx: number;
  lane: number;
  x: number;
  y: number;
  left: number;
};

/**
 * Очаги на кадре остова, нос вправо.
 * Палуба у ствола, люк, корма.
 */
const wreckFlames = [
  { x: 78, y: 44 },
  { x: 62, y: 36 },
  { x: 36, y: 44 },
] as const;

/** Клубы гибели сидят над листом корпуса и под забором. */
const deathDepth = 3.35;

/**
 * Гусеничные танки картинки. На сцене не больше двух.
 * Едут с края в случайную сторону по полосе выше блокпоста.
 * Каждые 20% ширины стоят секунду, стреляют кадром с повёрнутой
 * башней и стоят ещё секунду. Вспышка у дула — фигура кода.
 * За краем разворачиваются и едут назад.
 * На нуле — два клуба, как у самолёта, затем остов с огнём.
 * Остов лежит три секунды и пулю не держит.
 * Гильза тяжелее автоматной. Взрыв снаряда играет своими пикселями.
 */
export class Tanks {
  private readonly pockets: Pocket[];
  private units: Hull[] = [];
  private wrecks: Wreck[] = [];
  private hullSeq = 1;
  private wreckSeq = 1;
  private wreckSheet: ImageData | null = null;
  private incoming: Shell[] = [];
  private clock = 0;
  private frozen = false;
  private playerX = 0;
  private view: FrameLayout | null = null;
  private readonly pixels = new Map<number, ImageData>();
  private readonly ink = new Map<number, Ink>();
  private readonly scene: Phaser.Scene;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly fire: SheetBurn;
  private readonly exhaust: TankExhaust;
  private readonly debris: Debris;
  private readonly onKill: (points: number, rx: number, ry: number) => void;
  private readonly hpMul: number;
  private animReady = false;
  private sceneCovers: readonly Cover[] = [];

  constructor(
    scene: Phaser.Scene,
    groups: readonly TankGroup[],
    debris: Debris,
    onKill: (points: number, rx: number, ry: number) => void,
    hpMul = 1,
  ) {
    this.scene = scene;
    this.pockets = groups.map((group) => ({
      group,
      sent: 0,
      nextAt: 0,
      primed: false,
    }));
    this.debris = debris;
    this.onKill = onKill;
    this.hpMul = hpMul;
    this.bodies = scene.add.graphics().setDepth(3);
    this.exhaust = new TankExhaust(scene, 3.06);
    this.fire = new SheetBurn(scene, 3.12);
  }

  freeze(): void {
    this.frozen = true;
    this.dropShells();
  }

  note(): {
    clock: number;
    pockets: { sent: number; nextAt: number }[];
    units: {
      hp: number;
      heading: -1 | 1;
      lane: number;
      rx: number;
      since: number;
      anim: number;
    }[];
  } {
    return {
      clock: this.clock,
      pockets: this.pockets.map((pocket) => ({
        sent: pocket.sent,
        nextAt: pocket.nextAt,
      })),
      units: this.units
        .filter((hull) => hull.alive)
        .map((hull) => ({
          hp: hull.hp,
          heading: hull.heading,
          lane: hull.lane,
          rx: hull.rx,
          since: hull.since,
          anim: hull.anim,
        })),
    };
  }

  recall(data: unknown): void {
    const row = readRecord(data);
    if (!row) {
      return;
    }
    const clock = readNum(row.clock);
    if (clock !== null) {
      this.clock = Math.max(0, clock);
    }
    if (Array.isArray(row.pockets)) {
      row.pockets.forEach((item, index) => {
        const pocket = this.pockets[index];
        const saved = readRecord(item);
        if (!pocket || !saved) {
          return;
        }
        const sent = readNum(saved.sent);
        const nextAt = readNum(saved.nextAt);
        if (sent !== null) {
          pocket.sent = Math.max(0, Math.floor(sent));
          pocket.primed = true;
        }
        if (nextAt !== null) {
          pocket.nextAt = Math.max(0, nextAt);
        }
      });
    }
    if (!Array.isArray(row.units)) {
      return;
    }
    const units: Hull[] = [];
    for (const item of row.units) {
      const saved = readRecord(item);
      if (!saved) {
        continue;
      }
      const hp = readNum(saved.hp);
      const lane = readNum(saved.lane);
      const rx = readNum(saved.rx);
      const since = readNum(saved.since);
      const anim = readNum(saved.anim);
      const heading = saved.heading === -1 ? -1 : 1;
      if (hp === null || lane === null || rx === null || hp <= 0) {
        continue;
      }
      units.push({
        id: this.hullSeq,
        alive: true,
        hp,
        score: tracked.score,
        heading,
        lane,
        rx,
        since: since ?? 0,
        phase: 'run',
        aimT: 0,
        aimShot: false,
        anim: anim ?? 0,
        muzzle: 0,
        x: 0,
        y: 0,
      });
      this.hullSeq += 1;
    }
    this.units = units;
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place(view);
  }

  step(
    delta: number,
    view: FrameLayout,
    playerX: number,
    covers: readonly Cover[],
  ): void {
    this.view = view;
    this.playerX = playerX;
    this.sceneCovers = covers;
    if (!this.frozen) {
      this.clock += delta;
      for (const hull of this.units) {
        this.advance(hull, delta, view, covers);
      }
      this.units = this.units.filter((hull) => hull.alive);
      this.ageWrecks(delta);
      this.fire.step(delta);
      this.spawn(view);
    }
    this.place(view);
    const mounts = this.units
      .filter((hull) => hull.alive && hull.phase === 'run')
      .map((hull) => ({
        id: hull.id,
        heading: hull.heading,
        ...this.local(hull, tracked.exhaust.x, tracked.exhaust.y),
      }));
    this.exhaust.follow(delta, this.frozen, mounts);
  }

  arrive(
    delta: number,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    if (this.frozen) {
      return [];
    }
    const landed: FlightArrival[] = [];
    const pending: Shell[] = [];
    for (const shot of this.incoming) {
      shot.elapsed += delta;
      const to = this.flightEnd(view, shot);
      const pose = flightSample(
        shot.fromX,
        shot.fromY,
        to.x,
        to.y,
        shot.elapsed,
        shot.travelMs,
        blocks,
      );
      if (!pose.arrived) {
        pending.push(shot);
      } else {
        this.boom(pose.x, pose.y);
        shot.image.destroy();
        landed.push(pose);
      }
    }
    this.incoming = pending;
    return landed;
  }

  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    const out: ShotFace[] = [];
    const field = this.view?.field;
    for (const hull of this.units) {
      if (!hull.alive) {
        continue;
      }
      const body = this.bodyBox(hull);
      const foot = hull.y;
      const depth =
        field === undefined
          ? undefined
          : 3.05 + fieldShare(field, hull.x, hull.y).ry * 0.95;
      out.push(
        shotFace(
          this.bodies,
          body,
          (x, y) => this.opaque(hull, x, y) && !pointHidden(x, y, foot, covers),
          (x, y) => {
            this.wound(hull, amount, x, y);
            this.units = this.units.filter((unit) => unit.alive);
          },
          hull.y,
          depth,
        ),
      );
    }
    return out;
  }

  blast(x: number, y: number, covers: readonly Cover[]): void {
    const radius = grenade.blastRadius;
    for (const hull of this.units) {
      if (!hull.alive) {
        continue;
      }
      const body = this.bodyBox(hull);
      if (!circleHitsRect(x, y, radius, body)) {
        continue;
      }
      const cx = (body.left + body.right) / 2;
      const cy = (body.top + body.bottom) / 2;
      if (pointHidden(cx, cy, hull.y, covers)) {
        continue;
      }
      this.wound(hull, hull.hp);
    }
    this.units = this.units.filter((hull) => hull.alive);
  }

  draw(covers: readonly Cover[]): void {
    const gfx = this.bodies;
    gfx.clear();
    const marks = [
      ...this.units.map((hull) => ({ y: hull.y, hull, wreck: null })),
      ...this.wrecks.map((wreck) => ({
        y: wreck.y,
        hull: null,
        wreck,
      })),
    ].sort((a, b) => a.y - b.y);
    for (const mark of marks) {
      if (mark.hull) {
        this.stamp(gfx, mark.hull, covers);
      } else if (mark.wreck) {
        this.stampWreck(gfx, mark.wreck, covers);
      }
    }
    for (const hull of this.units) {
      if (hull.muzzle <= 0) {
        continue;
      }
      const at = this.muzzleAt(hull);
      if (!pointHidden(at.x, at.y, hull.y, covers)) {
        this.flash(gfx, hull);
      }
    }
    this.exhaust.draw();
    this.fire.draw();
  }

  drawBullets(
    _gfx: Phaser.GameObjects.Graphics,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void {
    for (const shot of this.incoming) {
      const to = this.flightEnd(view, shot);
      const pose = flightSample(
        shot.fromX,
        shot.fromY,
        to.x,
        to.y,
        shot.elapsed,
        shot.travelMs,
        blocks,
      );
      const angle = Math.atan2(to.y - shot.fromY, to.x - shot.fromX);
      shot.image.setPosition(pose.x, pose.y);
      shot.image.setRotation(angle + Math.PI);
      shot.image.setVisible(true);
    }
  }

  private spawn(view: FrameLayout): void {
    for (const pocket of this.pockets) {
      if (!pocket.primed) {
        pocket.nextAt = this.clock + waitMs(pocket.group.gap);
        pocket.primed = true;
      }
      if (pocket.sent >= pocket.group.count) {
        continue;
      }
      if (this.units.length >= tracked.cap) {
        return;
      }
      if (this.clock < pocket.nextAt) {
        continue;
      }
      this.units.push(this.hull(pocket.group, view));
      pocket.sent += 1;
      pocket.nextAt = this.clock + waitMs(pocket.group.gap);
    }
  }

  private hull(group: TankGroup, view: FrameLayout): Hull {
    const heading: -1 | 1 = Math.random() < 0.5 ? 1 : -1;
    const half = this.margin(view);
    const span = Math.max(0, group.band.near - group.band.far);
    const lane = group.band.far + Math.random() * span;
    const id = this.hullSeq;
    this.hullSeq += 1;
    return {
      id,
      alive: true,
      hp: scaleHp(tracked.hp, this.hpMul),
      score: tracked.score,
      heading,
      lane,
      rx: heading > 0 ? -half : 1 + half,
      since: 0,
      phase: 'run',
      aimT: 0,
      aimShot: false,
      anim: 0,
      muzzle: 0,
      x: 0,
      y: 0,
    };
  }

  private advance(
    hull: Hull,
    delta: number,
    view: FrameLayout,
    covers: readonly Cover[],
  ): void {
    hull.muzzle = Math.max(0, hull.muzzle - delta);
    if (hull.phase === 'aim') {
      this.aim(hull, delta, view);
      return;
    }
    const step = tracked.speed * (delta / 1000);
    const onScreen = hull.rx >= 0 && hull.rx <= 1;
    if (onScreen) {
      hull.since += step;
      if (hull.since >= tracked.shotSpan) {
        this.syncHull(hull, view);
        if (this.barrelOpen(hull, covers)) {
          hull.since -= tracked.shotSpan;
          hull.phase = 'aim';
          hull.aimT = 0;
          hull.aimShot = false;
          return;
        }
      }
    }
    hull.rx += hull.heading * step;
    const half = this.margin(view);
    const past =
      (hull.heading > 0 && hull.rx > 1 + half) ||
      (hull.heading < 0 && hull.rx < -half);
    if (past) {
      hull.heading = hull.heading > 0 ? -1 : 1;
      hull.since = 0;
    }
    hull.anim += delta;
  }

  /**
   * Секунда стоя, затем выстрел, затем ещё секунда.
   * Кадр с повёрнутой башней держится всё это время.
   */
  private aim(hull: Hull, delta: number, view: FrameLayout): void {
    hull.aimT += delta;
    const shotAt = tracked.holdMs;
    if (hull.aimT >= shotAt && !hull.aimShot) {
      hull.aimShot = this.launch(hull, view);
    }
    if (hull.aimT >= shotAt * 2 && hull.muzzle <= 0) {
      hull.phase = 'run';
    }
  }

  private launch(hull: Hull, view: FrameLayout): boolean {
    this.syncHull(hull, view);
    if (!this.barrelOpen(hull, this.sceneCovers)) {
      return false;
    }
    const from = this.muzzleAt(hull);
    const to = { x: this.playerX, y: soldierBodyY(view.track) };
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const span = view.width / frame.width;
    const travelMs = Math.max(
      tankShell.minTravelMs,
      (dist / (tankShell.speed * span)) * 1000,
    );
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const image = this.scene.add.image(from.x, from.y, tankShellImage.key);
    image.setScale(0.7);
    image.setDepth(4.2);
    image.setVisible(false);
    const tex = this.scene.textures.get(tankShellImage.key);
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.incoming.push({
      elapsed: 0,
      travelMs,
      fromX: from.x,
      fromY: from.y,
      aimX: to.x,
      image,
    });
    hull.muzzle = tracked.flashMs;
    const breech = this.breechAt(hull);
    ejectCasing(this.scene, breech.x, breech.y, angle, 4.3, 1.5, 3, 'rifle');
    return true;
  }

  private flightEnd(view: FrameLayout, shot: Shell): { x: number; y: number } {
    return { x: shot.aimX, y: soldierBodyY(view.track) };
  }

  private wound(hull: Hull, amount: number, atX?: number, atY?: number): void {
    if (!hull.alive || amount <= 0) {
      return;
    }
    const mark = this.bodyBox(hull);
    const x = atX ?? (mark.left + mark.right) / 2;
    const y = atY ?? (mark.top + mark.bottom) / 2;
    hull.hp -= amount;
    if (hull.hp > 0) {
      this.sparkHit(hull, x, y);
      return;
    }
    hull.alive = false;
    this.burst(hull);
    this.lay(hull);
    this.fell(hull.score, x, y);
  }

  /** Сначала нос, потом корпус. Слой выше листа, ниже забора. */
  private burst(hull: Hull): void {
    const nose = this.local(hull, 104, 40);
    const body = this.local(hull, 62, 46);
    jetDeathBlast(
      this.scene,
      nose,
      body,
      Math.max(0.7, tracked.frame / 150),
      deathDepth,
    );
  }

  private lay(hull: Hull): void {
    const wreck: Wreck = {
      id: this.wreckSeq,
      heading: hull.heading,
      rx: hull.rx,
      lane: hull.lane,
      x: hull.x,
      y: hull.y,
      left: tracked.wreckMs,
    };
    this.wreckSeq += 1;
    this.wrecks.push(wreck);
    this.fire.light(wreck.id, this.flames(wreck));
  }

  private ageWrecks(delta: number): void {
    const next: Wreck[] = [];
    for (const wreck of this.wrecks) {
      wreck.left -= delta;
      if (wreck.left <= 0) {
        this.fire.out(wreck.id);
        continue;
      }
      next.push(wreck);
    }
    this.wrecks = next;
  }

  private flames(wreck: Wreck): { x: number; y: number }[] {
    return wreckFlames.map((spot) =>
      this.spot(wreck.heading, wreck.x, wreck.y, spot.x, spot.y),
    );
  }

  private fell(points: number, x: number, y: number): void {
    const field = this.view?.field;
    if (!field) {
      this.onKill(points, 0.5, 0.5);
      return;
    }
    const share = fieldShare(field, x, y);
    this.onKill(points, share.rx, share.ry);
  }

  /**
   * Ствол и вспышка на кадре выстрела не закрыты ближним декором.
   */
  private barrelOpen(hull: Hull, covers: readonly Cover[]): boolean {
    const foot = hull.y;
    const bx = tracked.breech.x;
    const by = tracked.breech.y;
    const mx = tracked.muzzle.x;
    const my = tracked.muzzle.y;
    const steps = Math.max(Math.abs(mx - bx), Math.abs(my - by)) + 1;
    let sawBarrel = false;
    for (let i = 0; i <= steps; i += 1) {
      const t = steps > 0 ? i / steps : 0;
      const px = Math.round(bx + (mx - bx) * t);
      const py = Math.round(by + (my - by) * t);
      if (!this.fireOpaque(hull, px, py)) {
        continue;
      }
      sawBarrel = true;
      const at = this.local(hull, px, py);
      if (pointHidden(at.x, at.y, foot, covers)) {
        return false;
      }
    }
    return sawBarrel;
  }

  private syncHull(hull: Hull, view: FrameLayout): void {
    const field = view.field;
    hull.x = field.x + hull.rx * field.width;
    hull.y = field.y + belowHorizon(hull.lane, field);
  }

  private fireOpaque(hull: Hull, px: number, py: number): boolean {
    const sheet = this.frameData(tankWalk.length);
    if (!sheet) {
      return false;
    }
    if (px < 0 || py < 0 || px >= tracked.frame || py >= tracked.frame) {
      return false;
    }
    const srcX = hull.heading < 0 ? tracked.frame - 1 - px : px;
    const i = (py * tracked.frame + srcX) * 4;
    return (sheet.data[i + 3] ?? 0) >= 16;
  }

  private place(view: FrameLayout): void {
    const field = view.field;
    for (const hull of this.units) {
      hull.x = field.x + hull.rx * field.width;
      hull.y = field.y + belowHorizon(hull.lane, field);
    }
    for (const wreck of this.wrecks) {
      wreck.x = field.x + wreck.rx * field.width;
      wreck.y = field.y + belowHorizon(wreck.lane, field);
      this.fire.light(wreck.id, this.flames(wreck));
    }
  }

  private margin(view: FrameLayout): number {
    return tracked.frame / 2 / Math.max(1, view.field.width);
  }

  /** Кадр хода или клетка выстрела. Выстрел лежит следом за ходом. */
  private pose(hull: Hull): number {
    if (hull.phase === 'aim') {
      return tankWalk.length;
    }
    return this.frameIndex(hull);
  }

  private frameIndex(hull: Hull): number {
    const n = tankWalk.length;
    const step = Math.floor(hull.anim / tracked.animMs);
    return ((step % n) + n) % n;
  }

  private bodyBox(hull: Hull): HitBox {
    const index = this.pose(hull);
    const data = this.frameData(index);
    const ink = data ? this.frameInk(data, index) : null;
    const left = hull.x - tracked.frame / 2;
    const top = hull.y - tracked.sole;
    if (!ink) {
      return centerBox(hull.x, hull.y - tracked.sole / 2, 96, 48);
    }
    const flip = hull.heading < 0;
    const x0 = flip ? tracked.frame - 1 - ink.x1 : ink.x0;
    const x1 = flip ? tracked.frame - 1 - ink.x0 : ink.x1;
    return {
      left: left + x0,
      right: left + x1 + 1,
      top: top + ink.y0,
      bottom: top + ink.y1 + 1,
    };
  }

  private breechAt(hull: Hull): { x: number; y: number } {
    return this.local(hull, tracked.breech.x, tracked.breech.y);
  }

  private local(hull: Hull, px: number, py: number): { x: number; y: number } {
    return this.spot(hull.heading, hull.x, hull.y, px, py);
  }

  private spot(
    heading: -1 | 1,
    x: number,
    y: number,
    px: number,
    py: number,
  ): { x: number; y: number } {
    const flip = heading < 0;
    const sx = flip ? tracked.frame - 1 - px : px;
    const left = Math.round(x - tracked.frame / 2);
    const top = Math.round(y - tracked.sole);
    return { x: left + sx + 0.5, y: top + py + 0.5 };
  }

  private stamp(
    gfx: Phaser.GameObjects.Graphics,
    hull: Hull,
    covers: readonly Cover[],
  ): void {
    const index = this.pose(hull);
    const sheet = this.frameData(index);
    if (!sheet) {
      return;
    }
    this.paint(gfx, hull.heading, hull.x, hull.y, sheet, covers);
  }

  private stampWreck(
    gfx: Phaser.GameObjects.Graphics,
    wreck: Wreck,
    covers: readonly Cover[],
  ): void {
    const sheet = this.wreckData();
    if (!sheet) {
      return;
    }
    this.paint(gfx, wreck.heading, wreck.x, wreck.y, sheet, covers);
  }

  private paint(
    gfx: Phaser.GameObjects.Graphics,
    heading: -1 | 1,
    x: number,
    y: number,
    sheet: ImageData,
    covers: readonly Cover[],
  ): void {
    const flip = heading < 0;
    const fw = tracked.frame;
    const left = Math.round(x - fw / 2);
    const top = Math.round(y - tracked.sole);
    const foot = y;
    for (let dy = 0; dy < fw; dy += 1) {
      const destY = top + dy;
      let runX = 0;
      let runW = 0;
      let runColor = 0;
      const flush = (): void => {
        if (runW <= 0) {
          return;
        }
        gfx.fillStyle(runColor, 1);
        gfx.fillRect(runX, destY, runW, 1);
        runW = 0;
      };
      for (let dx = 0; dx < fw; dx += 1) {
        const srcX = flip ? fw - 1 - dx : dx;
        const i = (dy * fw + srcX) * 4;
        if ((sheet.data[i + 3] ?? 0) < 16) {
          flush();
          continue;
        }
        if (pointHidden(left + dx + 0.5, destY + 0.5, foot, covers)) {
          flush();
          continue;
        }
        const color =
          ((sheet.data[i] ?? 0) << 16) |
          ((sheet.data[i + 1] ?? 0) << 8) |
          (sheet.data[i + 2] ?? 0);
        const px = left + dx;
        if (runW > 0 && color === runColor && px === runX + runW) {
          runW += 1;
        } else {
          flush();
          runX = px;
          runW = 1;
          runColor = color;
        }
      }
      flush();
    }
  }

  /** Летящие искры с брони, как у самолёта и листового металла. */
  private sparkHit(hull: Hull, atX: number, atY: number): void {
    const at = this.sparkPoint(hull, atX, atY);
    this.debris.burst(at.x, at.y, 'spark', false, 'field');
  }

  /** Центр креста может лежать вне пикселя корпуса — прижимаем к броне. */
  private sparkPoint(
    hull: Hull,
    x: number,
    y: number,
  ): { x: number; y: number } {
    if (this.opaque(hull, x, y)) {
      return { x, y };
    }
    const body = this.bodyBox(hull);
    const cx = Math.min(body.right, Math.max(body.left, x));
    const cy = Math.min(body.bottom, Math.max(body.top, y));
    if (this.opaque(hull, cx, cy)) {
      return { x: cx, y: cy };
    }
    return { x: hull.x, y: hull.y - tracked.sole / 2 };
  }

  /** Вспышка по центру среза. Координата — пиксель кадра выстрела. */
  private flash(gfx: Phaser.GameObjects.Graphics, hull: Hull): void {
    const at = this.muzzleAt(hull);
    gfx.fillStyle(palette.tankBullet, 1);
    gfx.fillCircle(at.x, at.y, 7);
    gfx.fillStyle(palette.star, 1);
    gfx.fillCircle(at.x, at.y, 4);
    gfx.fillStyle(palette.muzzle, 1);
    gfx.fillCircle(at.x, at.y, 2);
  }

  private muzzleAt(hull: Hull): { x: number; y: number } {
    return this.local(hull, tracked.muzzle.x, tracked.muzzle.y);
  }

  private opaque(hull: Hull, x: number, y: number): boolean {
    const index = this.pose(hull);
    const sheet = this.frameData(index);
    if (!sheet) {
      return false;
    }
    const left = hull.x - tracked.frame / 2;
    const top = hull.y - tracked.sole;
    const dx = Math.floor(x - left);
    const dy = Math.floor(y - top);
    if (dx < 0 || dy < 0 || dx >= tracked.frame || dy >= tracked.frame) {
      return false;
    }
    const srcX = hull.heading < 0 ? tracked.frame - 1 - dx : dx;
    const i = (dy * tracked.frame + srcX) * 4;
    return (sheet.data[i + 3] ?? 0) >= 16;
  }

  private frameData(index: number): ImageData | null {
    const cached = this.pixels.get(index);
    if (cached) {
      return cached;
    }
    const spec = index === tankWalk.length ? tankFire : tankWalk[index];
    if (!spec || !this.scene.textures.exists(spec.key)) {
      return null;
    }
    const source = this.scene.textures
      .get(spec.key)
      .getSourceImage() as CanvasImageSource;
    const canvas = document.createElement('canvas');
    canvas.width = tracked.frame;
    canvas.height = tracked.frame;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, tracked.frame, tracked.frame);
    this.pixels.set(index, data);
    return data;
  }

  private wreckData(): ImageData | null {
    if (this.wreckSheet) {
      return this.wreckSheet;
    }
    if (!this.scene.textures.exists(tankWreck.key)) {
      return null;
    }
    const source = this.scene.textures
      .get(tankWreck.key)
      .getSourceImage() as CanvasImageSource;
    const canvas = document.createElement('canvas');
    canvas.width = tracked.frame;
    canvas.height = tracked.frame;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, tracked.frame, tracked.frame);
    this.wreckSheet = data;
    return data;
  }

  private frameInk(sheet: ImageData, index: number): Ink | null {
    const cached = this.ink.get(index);
    if (cached) {
      return cached;
    }
    let x0: number = tracked.frame;
    let y0: number = tracked.frame;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < tracked.frame; y += 1) {
      for (let x = 0; x < tracked.frame; x += 1) {
        const i = (y * tracked.frame + x) * 4;
        if ((sheet.data[i + 3] ?? 0) < 16) {
          continue;
        }
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    if (x1 < 0) {
      return null;
    }
    const ink = { x0, y0, x1, y1 };
    this.ink.set(index, ink);
    return ink;
  }

  private boom(x: number, y: number): void {
    this.ensureAnim();
    if (!this.scene.anims.exists(tankBurst.anim)) {
      return;
    }
    const boom = this.scene.add.sprite(x, y, tankBurst.key);
    boom.setOrigin(0.5, 0.5);
    boom.setScale(1);
    boom.setDepth(4.6);
    boom.play(tankBurst.anim);
    boom.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      boom.destroy();
    });
  }

  private ensureAnim(): void {
    if (this.animReady) {
      return;
    }
    if (!this.scene.textures.exists(tankBurst.key)) {
      return;
    }
    this.scene.textures
      .get(tankBurst.key)
      .setFilter(Phaser.Textures.FilterMode.NEAREST);
    if (!this.scene.anims.exists(tankBurst.anim)) {
      this.scene.anims.create({
        key: tankBurst.anim,
        frames: this.scene.anims.generateFrameNumbers(tankBurst.key, {
          start: 0,
          end: tankBurst.frames - 1,
        }),
        frameRate: tankBurst.frameRate,
        repeat: 0,
      });
    }
    this.animReady = true;
  }

  private dropShells(): void {
    for (const shot of this.incoming) {
      shot.image.destroy();
    }
    this.incoming.length = 0;
  }
}

function waitMs(gap: Wait): number {
  return gap.min + Math.random() * Math.max(0, gap.max - gap.min);
}
