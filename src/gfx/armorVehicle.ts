import Phaser from 'phaser';
import {
  centerBox,
  circleHitsRect,
  flightSample,
  rectsOverlap,
  type FlightArrival,
  type FlightBlock,
  type HitBox,
} from '../hit';
import {
  type ArmorKind,
  type ArmorVehicleSpec,
  armorCap,
  armorSpecs,
} from '../armorSpec';
import { grenade, volley } from '../constants';
import { ejectCasing } from '../casing';
import {
  ensureVolleyFlightBullet,
  volleyFlightBullet,
} from '../volleyFlightBullet';
import { scaleHp } from '../difficulty';
import {
  readNum,
  readRecord,
  readBullet,
  type BulletRow,
} from '../fieldSnapshot';
import { pointHidden, shotFace, type Cover, type ShotFace } from '../cover';
import {
  belowHorizon,
  movementScale,
  fieldShare,
  soldierBodyY,
  type FrameLayout,
} from '../layout';
import { palette } from '../palette';
import { waitMs, type ArmorGroup, type Wait } from '../wave';
import { enemyScale, unit } from '../world/village';
import { playBtrShot, playHeavyShot } from './shotSound';
import { playBurst } from './burst';
import { deathBlast } from './deathBlast';
import { frameInk } from './frameInk';
import { SheetBurn } from './sheetBurn';
import { ArmorExhaust } from './armorExhaust';
import { armorRaster, type ArmorRaster } from './armorRaster';
import type { Debris } from './debris';

type Hull = {
  id: number;
  kind: ArmorKind;
  alive: boolean;
  hp: number;
  score: number;
  heading: -1 | 1;
  lane: number;
  rx: number;
  /** Пройденная доля ширины с прошлого выстрела, только на экране. */
  since: number;
  /** run — кадры хода. aim — кадр с повёрнутой башней, машина стоит. */
  phase: 'run' | 'aim';
  aimT: number;
  /** Очередь в паузе aim. */
  shotsLeft: number;
  burstWait: number;
  anim: number;
  muzzle: number;
  x: number;
  y: number;
};

type Shell = BulletRow & {
  heavy: boolean;
  image: Phaser.GameObjects.Image;
};

type Pocket = {
  group: ArmorGroup;
  sent: number;
  nextAt: number;
  primed: boolean;
};

type Ink = { x0: number; y0: number; x1: number; y1: number };

type Wreck = {
  id: number;
  kind: ArmorKind;
  heading: -1 | 1;
  rx: number;
  lane: number;
  x: number;
  y: number;
  left: number;
};

/** Клубы гибели сидят над листом корпуса и под забором. */
const deathDepth = 3.35;

/**
 * Гусеничные танки и БТР — один контракт. На сцене не больше armorCap.
 * Едут с края в случайную сторону по полосе выше блокпоста.
 * Каждые 20% ширины стоят секунду, стреляют кадром с повёрнутой
 * башней и стоят ещё секунду. Вспышка у дула — фигура кода.
 * За краем разворачиваются и едут назад.
 * На нуле — два клуба, как у самолёта, затем остов с огнём.
 * Остов лежит три секунды и пулю не держит.
 * Гильза тяжелее автоматной. Взрыв снаряда играет своими пикселями.
 */
export class ArmorVehicle {
  private readonly pockets: Pocket[];
  private units: Hull[] = [];
  private wrecks: Wreck[] = [];
  private hullSeq = 1;
  private wreckSeq = 1;
  private readonly wreckSheets = new Map<ArmorKind, ImageData>();
  private incoming: Shell[] = [];
  private clock = 0;
  private frozen = false;
  private playerX = 0;
  private view: FrameLayout | null = null;
  private readonly pixels = new Map<number, ImageData>();
  private readonly ink = new WeakMap<ImageData, Ink>();
  private readonly scene: Phaser.Scene;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly fire: SheetBurn;
  private readonly exhaust: ArmorExhaust;
  private readonly debris: Debris;
  private readonly onKill: (points: number, rx: number, ry: number) => void;
  private readonly hpMul: number;
  private sceneCovers: readonly Cover[] = [];
  private spawnWaveDepth = 0;

  constructor(
    scene: Phaser.Scene,
    groups: readonly ArmorGroup[],
    debris: Debris,
    onKill: (points: number, rx: number, ry: number) => void,
    hpMul = 1,
  ) {
    this.scene = scene;
    ensureVolleyFlightBullet(scene);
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
    this.exhaust = new ArmorExhaust(scene, 3.06);
    this.fire = new SheetBurn(scene, 3.12);
  }

  private spec(hull: Hull): ArmorVehicleSpec {
    return armorSpecs[hull.kind];
  }

  private layout(
    spec: ArmorVehicleSpec,
    foot: number,
  ): {
    scale: number;
    fw: number;
    halfW: number;
    sole: number;
  } {
    // 116 пикселей силуэта танка соответствуют ширине 176 в мире.
    const scale = this.view?.field.projected
      ? (spec.displayScale * (176 / 116) * enemyScale(foot, this.view.field)) /
        unit
      : spec.displayScale;
    return {
      scale,
      fw: spec.frame,
      halfW: (spec.frame * scale) / 2,
      sole: spec.sole * scale,
    };
  }

  freeze(): void {
    this.frozen = true;
    this.dropShells();
  }

  /** Все живые машины падают, как от попадания. */
  slayAlive(): void {
    for (const hull of this.units) {
      if (!hull.alive) {
        continue;
      }
      this.wound(hull, hull.hp);
    }
    this.units = this.units.filter((hull) => hull.alive);
  }

  /** Снять остовы и их огонь. Кнопка B не оставляет их на боссе. */
  clearWrecks(): void {
    for (const wreck of this.wrecks) {
      this.fire.out(wreck.id);
    }
    this.wrecks = [];
  }

  /** Кто ещё не выехал. Очередь группы закрыта. */
  dropQueue(): number {
    let left = 0;
    for (const pocket of this.pockets) {
      left += Math.max(0, pocket.group.count - pocket.sent);
      pocket.sent = pocket.group.count;
      pocket.primed = true;
    }
    return left;
  }

  note(): {
    shots?: (BulletRow & { heavy: boolean })[];
    clock: number;
    pockets: { sent: number; nextAt: number }[];
    units: {
      kind?: ArmorKind;
      phase?: Hull['phase'];
      aimT?: number;
      shotsLeft?: number;
      burstWait?: number;
      hp: number;
      heading: -1 | 1;
      lane: number;
      rx: number;
      since: number;
      anim: number;
    }[];
  } {
    return {
      shots: this.view?.field.projected
        ? this.incoming.map(({ image: _image, ...row }) => row)
        : undefined,
      clock: this.clock,
      pockets: this.pockets.map((pocket) => ({
        sent: pocket.sent,
        nextAt: pocket.nextAt,
      })),
      units: this.units
        .filter((hull) => hull.alive)
        .map((hull) => ({
          kind: hull.kind,
          ...(this.view?.field.projected && hull.phase === 'aim'
            ? {
                phase: hull.phase,
                aimT: hull.aimT,
                shotsLeft: hull.shotsLeft,
                burstWait: hull.burstWait,
              }
            : {}),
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
    if (Array.isArray(row.shots)) {
      for (const item of row.shots) {
        const path = readBullet(item);
        const heavy = readRecord(item)?.heavy;
        if (!path || typeof heavy !== 'boolean') {
          continue;
        }
        const spec = armorSpecs[heavy ? 'tank' : 'btr'];
        this.incoming.push({
          ...path,
          heavy,
          image: this.shellImage(path.fromX, path.fromY, spec),
        });
      }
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
      const kind: ArmorKind = saved.kind === 'btr' ? 'btr' : 'tank';
      if (hp === null || lane === null || rx === null || hp <= 0) {
        continue;
      }
      units.push({
        id: this.hullSeq,
        kind,
        alive: true,
        hp,
        score: armorSpecs[kind].score,
        heading,
        lane,
        rx,
        since: since ?? 0,
        phase: saved.phase === 'aim' ? 'aim' : 'run',
        aimT: Math.max(0, readNum(saved.aimT) ?? 0),
        shotsLeft: Math.max(0, readNum(saved.shotsLeft) ?? 0),
        burstWait: Math.max(0, readNum(saved.burstWait) ?? 0),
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

  setSpawnWaveDepth(depth: number): void {
    this.spawnWaveDepth = Math.max(0, Math.floor(depth));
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
      this.spawn(view);
    }
    this.ageWrecks(delta);
    this.fire.step(delta);
    this.place(view);
    const mounts = this.units
      .filter((hull) => hull.alive && hull.phase === 'run')
      .map((hull) => {
        const spec = this.spec(hull);
        return {
          id: hull.id,
          heading: hull.heading,
          ...this.local(hull, spec.exhaust.x, spec.exhaust.y),
        };
      });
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
        if (shot.heavy) {
          this.boom(pose.x, pose.y);
        }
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
      const grid = this.raster(hull.kind, hull.x, hull.y);
      const body = this.bodyBox(hull, grid);
      const depth =
        field === undefined
          ? undefined
          : 3.05 + fieldShare(field, hull.x, hull.y).ry * 0.95;
      out.push(
        shotFace(
          this.bodies,
          body,
          (x, y) => this.opaque(hull, x, y, grid, covers),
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

  /**
   * nearer — босс своим слоем ниже техники.
   * Дальний остов в его пикселях не рисуется, ближний остаётся сверху.
   */
  draw(covers: readonly Cover[], nearer: readonly Cover[] = []): void {
    const hide = nearer.length > 0 ? [...covers, ...nearer] : covers;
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
        this.stamp(gfx, mark.hull, hide);
      } else if (mark.wreck) {
        this.stampWreck(gfx, mark.wreck, hide);
      }
    }
    for (const hull of this.units) {
      if (hull.muzzle <= 0) {
        continue;
      }
      const at = this.muzzleAt(hull);
      if (!pointHidden(at.x, at.y, hull.y, hide)) {
        this.flash(gfx, hull);
      }
    }
    this.exhaust.draw();
    this.fire.draw(nearer);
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

  private countAlive(): number {
    return this.units.filter((hull) => hull.alive).length;
  }

  private spawn(view: FrameLayout): void {
    for (let index = 0; index < this.pockets.length; index += 1) {
      const pocket = this.pockets[index];
      if (!pocket) {
        continue;
      }
      if (this.spawnWaveDepth < armorWaveGate(pocket.group)) {
        continue;
      }
      if (pocket.group.hold && !this.earlierSent(index)) {
        continue;
      }
      if (!pocket.primed) {
        pocket.nextAt = this.clock + waitMs(this.opening(pocket.group));
        pocket.primed = true;
      }
      if (pocket.sent >= pocket.group.count) {
        continue;
      }
      if (this.countAlive() >= armorCap) {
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

  /** Предыдущая группа списка уже выехала. */
  private earlierSent(index: number): boolean {
    const prev = this.pockets[index - 1];
    if (!prev) {
      return true;
    }
    return prev.sent >= prev.group.count;
  }

  /** Первая машина волны: hold, если задан, иначе gap. */
  private opening(group: ArmorGroup): Wait {
    return group.hold ?? group.gap;
  }

  private hull(group: ArmorGroup, view: FrameLayout): Hull {
    const heading: -1 | 1 = Math.random() < 0.5 ? 1 : -1;
    const span = Math.max(0, group.band.near - group.band.far);
    const lane = group.band.far + Math.random() * span;
    const margin = this.margin(view, group.kind, lane);
    const spec = armorSpecs[group.kind];
    const id = this.hullSeq;
    this.hullSeq += 1;
    return {
      id,
      kind: group.kind,
      alive: true,
      hp: scaleHp(spec.hp, this.hpMul),
      score: spec.score,
      heading,
      lane,
      rx: heading > 0 ? -margin : 1 + margin,
      since: 0,
      phase: 'run',
      aimT: 0,
      shotsLeft: 0,
      burstWait: 0,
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
    const spec = this.spec(hull);
    hull.muzzle = Math.max(0, hull.muzzle - delta);
    if (hull.phase === 'aim') {
      this.aim(hull, delta, view);
      return;
    }
    const step = spec.speed * (delta / 1000);
    const inField = hull.rx >= 0 && hull.rx <= 1;
    if (inField) {
      hull.since += step;
      if (hull.since >= spec.shotSpan) {
        this.syncHull(hull, view);
        if (this.barrelOpen(hull, covers)) {
          hull.since -= spec.shotSpan;
          hull.phase = 'aim';
          hull.aimT = 0;
          hull.shotsLeft = spec.shot.burst;
          hull.burstWait = 0;
          return;
        }
      }
    }
    hull.rx += hull.heading * step;
    const margin = this.margin(view, hull.kind, hull.lane);
    const past =
      (hull.heading > 0 && hull.rx > 1 + margin) ||
      (hull.heading < 0 && hull.rx < -margin);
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
    const spec = this.spec(hull);
    hull.aimT += delta;
    const shotAt = spec.holdMs;
    if (hull.aimT >= shotAt && hull.shotsLeft > 0) {
      hull.burstWait -= delta;
      if (hull.burstWait <= 0 && this.launch(hull, view)) {
        hull.shotsLeft -= 1;
        hull.burstWait = hull.shotsLeft > 0 ? spec.shot.gapMs : 0;
      }
    }
    if (hull.aimT >= shotAt * 2 && hull.muzzle <= 0 && hull.shotsLeft <= 0) {
      hull.phase = 'run';
    }
  }

  private launch(hull: Hull, view: FrameLayout): boolean {
    const spec = this.spec(hull);
    this.syncHull(hull, view);
    if (!this.barrelOpen(hull, this.sceneCovers)) {
      return false;
    }
    const from = this.muzzleAt(hull);
    const to = { x: this.playerX, y: soldierBodyY(view.track) };
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const span = movementScale(view);
    const travelMs = Math.max(
      spec.shot.minTravelMs,
      (dist / (spec.shot.speed * span)) * 1000,
    );
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const image = this.shellImage(from.x, from.y, spec);
    this.incoming.push({
      elapsed: 0,
      travelMs,
      fromX: from.x,
      fromY: from.y,
      aimX: to.x,
      aimY: to.y,
      image,
      heavy: spec.shot.heavy,
    });
    hull.muzzle = spec.flashMs;
    const breech = this.breechAt(hull);
    ejectCasing(
      this.scene,
      breech.x,
      breech.y,
      angle,
      4.3,
      spec.shot.casingScale,
      spec.shot.casingHeft,
      spec.shot.casing,
    );
    if (hull.kind === 'tank') {
      playHeavyShot(this.scene);
    } else {
      playBtrShot(this.scene);
    }
    return true;
  }

  private shellImage(x: number, y: number, spec: ArmorVehicleSpec) {
    const image = this.scene.add.image(x, y, spec.shot.shellKey);
    if (spec.shot.heavy) {
      image.setScale(spec.shot.shellScale);
    } else {
      image.setScale(
        volley.length / volleyFlightBullet.width,
        volley.thickness / volleyFlightBullet.height,
      );
    }
    image.setDepth(4.2);
    image.setVisible(false);
    const tex = this.scene.textures.get(spec.shot.shellKey);
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    return image;
  }

  private flightEnd(view: FrameLayout, shot: Shell): { x: number; y: number } {
    return {
      x: shot.aimX,
      y: view.field.projected ? shot.aimY : soldierBodyY(view.track),
    };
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
    const spec = this.spec(hull);
    const nose = this.local(hull, spec.deathNose.x, spec.deathNose.y);
    const body = this.local(hull, spec.deathBody.x, spec.deathBody.y);
    deathBlast(
      this.scene,
      nose,
      body,
      Math.max(0.7, spec.frame / 150),
      deathDepth,
    );
  }

  private lay(hull: Hull): void {
    const spec = this.spec(hull);
    const wreck: Wreck = {
      id: this.wreckSeq,
      kind: hull.kind,
      heading: hull.heading,
      rx: hull.rx,
      lane: hull.lane,
      x: hull.x,
      y: hull.y,
      left: spec.wreckMs,
    };
    this.wreckSeq += 1;
    this.wrecks.push(wreck);
    this.fire.light(wreck.id, this.flames(wreck), wreck.y);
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
    const flames = armorSpecs[wreck.kind].wreckFlames;
    return flames.map((spot) =>
      this.spot(wreck.kind, wreck.heading, wreck.x, wreck.y, spot.x, spot.y),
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
    const spec = this.spec(hull);
    const foot = hull.y;
    const bx = spec.breech.x;
    const by = spec.breech.y;
    const mx = spec.muzzle.x;
    const my = spec.muzzle.y;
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
    const spec = this.spec(hull);
    const sheet = this.frameData(hull.kind, spec.walk.length);
    if (!sheet) {
      return false;
    }
    if (px < 0 || py < 0 || px >= spec.frame || py >= spec.frame) {
      return false;
    }
    const srcX = hull.heading < 0 ? spec.frame - 1 - px : px;
    const i = (py * spec.frame + srcX) * 4;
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
      this.fire.light(wreck.id, this.flames(wreck), wreck.y);
    }
  }

  private margin(view: FrameLayout, kind: ArmorKind, lane: number): number {
    const { halfW } = this.layout(
      armorSpecs[kind],
      view.field.y + lane * view.field.height,
    );
    return (halfW + (view.sideExtra ?? 0)) / Math.max(1, view.field.width);
  }

  /** Кадр хода или клетка выстрела. Выстрел лежит следом за ходом. */
  private pose(hull: Hull): number {
    const spec = this.spec(hull);
    if (hull.phase === 'aim') {
      return spec.walk.length;
    }
    return this.frameIndex(hull);
  }

  private frameIndex(hull: Hull): number {
    const spec = this.spec(hull);
    const n = spec.walk.length;
    const step = Math.floor(hull.anim / spec.animMs);
    return ((step % n) + n) % n;
  }

  private raster(kind: ArmorKind, x: number, y: number): ArmorRaster | null {
    if (!this.view?.field.projected) {
      return null;
    }
    const spec = armorSpecs[kind];
    return armorRaster(
      this.scene.cameras.main,
      x,
      y,
      spec.frame,
      spec.sole,
      this.layout(spec, y).scale,
    );
  }

  private bodyBox(hull: Hull, grid: ArmorRaster | null = null): HitBox {
    const spec = this.spec(hull);
    const lay = this.layout(spec, hull.y);
    const index = this.pose(hull);
    const data = this.frameData(hull.kind, index);
    const ink = data ? this.frameInk(data, lay.fw) : null;
    if (!ink) {
      return centerBox(
        hull.x,
        hull.y - lay.sole / 2,
        96 * lay.scale,
        48 * lay.scale,
      );
    }
    const flip = hull.heading < 0;
    const x0 = flip ? lay.fw - 1 - ink.x1 : ink.x0;
    const x1 = flip ? lay.fw - 1 - ink.x0 : ink.x1;
    if (grid) {
      return {
        left: grid.x.edge(x0),
        right: grid.x.edge(x1 + 1),
        top: grid.y.edge(ink.y0),
        bottom: grid.y.edge(ink.y1 + 1),
      };
    }
    const left = hull.x - lay.halfW;
    const top = hull.y - lay.sole;
    const s = lay.scale;
    return {
      left: left + x0 * s,
      right: left + (x1 + 1) * s,
      top: top + ink.y0 * s,
      bottom: top + (ink.y1 + 1) * s,
    };
  }

  private breechAt(hull: Hull): { x: number; y: number } {
    const spec = this.spec(hull);
    return this.local(hull, spec.breech.x, spec.breech.y);
  }

  private local(hull: Hull, px: number, py: number): { x: number; y: number } {
    return this.spot(hull.kind, hull.heading, hull.x, hull.y, px, py);
  }

  private spot(
    kind: ArmorKind,
    heading: -1 | 1,
    x: number,
    y: number,
    px: number,
    py: number,
  ): { x: number; y: number } {
    const spec = armorSpecs[kind];
    const lay = this.layout(spec, y);
    const flip = heading < 0;
    const sx = flip ? lay.fw - 1 - px : px;
    if (this.view?.field.projected) {
      return {
        x: x + (sx + 0.5 - lay.fw / 2) * lay.scale,
        y: y + (py + 0.5 - spec.sole) * lay.scale,
      };
    }
    const left = Math.round(x - lay.halfW);
    const top = Math.round(y - lay.sole);
    const s = lay.scale;
    return { x: left + (sx + 0.5) * s, y: top + (py + 0.5) * s };
  }

  private stamp(
    gfx: Phaser.GameObjects.Graphics,
    hull: Hull,
    covers: readonly Cover[],
  ): void {
    const index = this.pose(hull);
    const sheet = this.frameData(hull.kind, index);
    if (!sheet) {
      return;
    }
    this.paint(gfx, hull.kind, hull.heading, hull.x, hull.y, sheet, covers);
  }

  private stampWreck(
    gfx: Phaser.GameObjects.Graphics,
    wreck: Wreck,
    covers: readonly Cover[],
  ): void {
    const sheet = this.wreckData(wreck.kind);
    if (!sheet) {
      return;
    }
    this.paint(gfx, wreck.kind, wreck.heading, wreck.x, wreck.y, sheet, covers);
  }

  private paint(
    gfx: Phaser.GameObjects.Graphics,
    kind: ArmorKind,
    heading: -1 | 1,
    x: number,
    y: number,
    sheet: ImageData,
    covers: readonly Cover[],
  ): void {
    const spec = armorSpecs[kind];
    const lay = this.layout(spec, y);
    const flip = heading < 0;
    const fw = lay.fw;
    const s = lay.scale;
    const left = Math.round(x - lay.halfW);
    const top = Math.round(y - lay.sole);
    const foot = y;
    const grid = this.raster(kind, x, y);
    const ink = grid ? this.frameInk(sheet, fw) : null;
    const width = grid?.x.size ?? fw;
    const height = grid?.y.size ?? fw;
    const pixelW = grid?.x.step ?? 1;
    const pixelH = grid?.y.step ?? 1;
    if (grid) {
      const box = {
        left: grid.x.world(0),
        right: grid.x.world(width),
        top: grid.y.world(0),
        bottom: grid.y.world(height),
      };
      covers = covers.filter((c) => rectsOverlap(box, c.box));
    }
    for (let dy = 0; dy < height; dy += 1) {
      const sy = grid ? grid.y.source(dy) : dy;
      if (ink && (sy < ink.y0 || sy > ink.y1)) {
        continue;
      }
      const destY = grid ? grid.y.world(dy) : top + Math.round(dy * s);
      let runX = 0;
      let runW = 0;
      let runColor = 0;
      const flush = (): void => {
        if (runW <= 0) {
          return;
        }
        gfx.fillStyle(runColor, 1);
        gfx.fillRect(runX, destY, runW * pixelW, pixelH);
        runW = 0;
      };
      for (let dx = 0; dx < width; dx += 1) {
        const sx = grid ? grid.x.source(dx) : dx;
        const srcX = flip ? fw - 1 - sx : sx;
        const i = (sy * fw + srcX) * 4;
        if ((sheet.data[i + 3] ?? 0) < 16) {
          flush();
          continue;
        }
        const px = grid ? grid.x.world(dx) : left + Math.round(dx * s);
        if (
          covers.length &&
          pointHidden(px + pixelW / 2, destY + pixelH / 2, foot, covers)
        ) {
          flush();
          continue;
        }
        const color =
          ((sheet.data[i] ?? 0) << 16) |
          ((sheet.data[i + 1] ?? 0) << 8) |
          (sheet.data[i + 2] ?? 0);
        if (runW > 0 && color === runColor && (grid || px === runX + runW)) {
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
    const lay = this.layout(this.spec(hull), hull.y);
    return { x: hull.x, y: hull.y - lay.sole / 2 };
  }

  /** Вспышка по центру среза. Координата — пиксель кадра выстрела. */
  private flash(gfx: Phaser.GameObjects.Graphics, hull: Hull): void {
    const at = this.muzzleAt(hull);
    gfx.fillStyle(palette.muzzleRing, 1);
    gfx.fillCircle(at.x, at.y, 7);
    gfx.fillStyle(palette.star, 1);
    gfx.fillCircle(at.x, at.y, 4);
    gfx.fillStyle(palette.muzzle, 1);
    gfx.fillCircle(at.x, at.y, 2);
  }

  private muzzleAt(hull: Hull): { x: number; y: number } {
    const spec = this.spec(hull);
    return this.local(hull, spec.muzzle.x, spec.muzzle.y);
  }

  private opaque(
    hull: Hull,
    x: number,
    y: number,
    grid = this.raster(hull.kind, hull.x, hull.y),
    covers: readonly Cover[] = [],
  ): boolean {
    const spec = this.spec(hull);
    const index = this.pose(hull);
    const sheet = this.frameData(hull.kind, index);
    if (!sheet) {
      return false;
    }
    const lay = this.layout(spec, hull.y);
    let dx: number;
    let dy: number;
    if (grid) {
      const col = grid.x.pixel(x);
      const row = grid.y.pixel(y);
      if (col < 0 || row < 0 || col >= grid.x.size || row >= grid.y.size) {
        return false;
      }
      dx = grid.x.source(col);
      dy = grid.y.source(row);
      x = grid.x.world(col + 0.5);
      y = grid.y.world(row + 0.5);
    } else {
      dx = Math.floor((x - (hull.x - lay.halfW)) / lay.scale);
      dy = Math.floor((y - (hull.y - lay.sole)) / lay.scale);
    }
    if (dx < 0 || dy < 0 || dx >= lay.fw || dy >= lay.fw) {
      return false;
    }
    const srcX = hull.heading < 0 ? lay.fw - 1 - dx : dx;
    const i = (dy * lay.fw + srcX) * 4;
    return (sheet.data[i + 3] ?? 0) >= 16 && !pointHidden(x, y, hull.y, covers);
  }

  private pixelKey(kind: ArmorKind, index: number): number {
    return (kind === 'btr' ? 16 : 0) + index;
  }

  private frameData(kind: ArmorKind, index: number): ImageData | null {
    const key = this.pixelKey(kind, index);
    const cached = this.pixels.get(key);
    if (cached) {
      return cached;
    }
    const spec = armorSpecs[kind];
    const frameSpec = index === spec.walk.length ? spec.fire : spec.walk[index];
    if (!frameSpec || !this.scene.textures.exists(frameSpec.key)) {
      return null;
    }
    const source = this.scene.textures
      .get(frameSpec.key)
      .getSourceImage() as CanvasImageSource;
    const canvas = document.createElement('canvas');
    canvas.width = spec.frame;
    canvas.height = spec.frame;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, spec.frame, spec.frame);
    this.stripMarker(data, spec);
    if (spec.facesLeft) {
      this.flipHorizontal(data);
    }
    this.pixels.set(key, data);
    return data;
  }

  private flipHorizontal(data: ImageData): void {
    const { width, height } = data;
    const px = data.data;
    const stride = width * 4;
    for (let y = 0; y < height; y += 1) {
      const row = y * stride;
      for (let x = 0; x < Math.floor(width / 2); x += 1) {
        const l = row + x * 4;
        const r = row + (width - 1 - x) * 4;
        for (let c = 0; c < 4; c += 1) {
          const t = px[l + c] ?? 0;
          px[l + c] = px[r + c] ?? 0;
          px[r + c] = t;
        }
      }
    }
  }

  private stripMarker(data: ImageData, spec: ArmorVehicleSpec): void {
    const mark = spec.muzzleMarker;
    if (!mark) {
      return;
    }
    const slack = mark.slack;
    for (let i = 0; i < data.data.length; i += 4) {
      const r = data.data[i] ?? 0;
      const g = data.data[i + 1] ?? 0;
      const b = data.data[i + 2] ?? 0;
      if (
        Math.abs(r - mark.r) <= slack &&
        Math.abs(g - mark.g) <= slack &&
        Math.abs(b - mark.b) <= slack
      ) {
        data.data[i + 3] = 0;
      }
    }
  }

  private wreckData(kind: ArmorKind): ImageData | null {
    const cached = this.wreckSheets.get(kind);
    if (cached) {
      return cached;
    }
    const spec = armorSpecs[kind];
    if (!this.scene.textures.exists(spec.wreck.key)) {
      return null;
    }
    const source = this.scene.textures
      .get(spec.wreck.key)
      .getSourceImage() as CanvasImageSource;
    const canvas = document.createElement('canvas');
    canvas.width = spec.frame;
    canvas.height = spec.frame;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, spec.frame, spec.frame);
    if (spec.facesLeft) {
      this.flipHorizontal(data);
    }
    this.wreckSheets.set(kind, data);
    return data;
  }

  private frameInk(sheet: ImageData, fw: number): Ink | null {
    const cached = this.ink.get(sheet);
    if (cached) {
      return cached;
    }
    const ink = frameInk(sheet.data, fw, fw, fw, 0);
    if (!ink) {
      return null;
    }
    this.ink.set(sheet, ink);
    return ink;
  }

  private boom(x: number, y: number): void {
    playBurst(this.scene, x, y);
  }

  private dropShells(): void {
    for (const shot of this.incoming) {
      shot.image.destroy();
    }
    this.incoming.length = 0;
  }
}

function armorWaveGate(group: ArmorGroup): number {
  if (group.afterWaves !== undefined) {
    return Math.max(0, Math.floor(group.afterWaves));
  }
  return group.kind === 'btr' ? 1 : 3;
}
