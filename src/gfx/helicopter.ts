import Phaser from 'phaser';
import {
  centerBox,
  circleHitsRect,
  type FlightArrival,
  type FlightBlock,
  type HitBox,
} from '../hit';
import { frame, grenade } from '../constants';
import { scaleHp } from '../difficulty';
import { readNum, readRecord } from '../fieldSnapshot';
import { pointHidden, shotFace, type Cover, type ShotFace } from '../cover';
import { fieldShare, soldierBodyY, type FrameLayout } from '../layout';
import { heliCap, heliSpec } from '../heliSpec';
import { waitMs, type HelicopterGroup, type Wait } from '../wave';
import { deathBlast } from './deathBlast';
import { frameInk } from './frameInk';
import { playBurst } from './burst';
import {
  ensureRocket,
  puffRocketSmoke,
  rocketSpriteScale,
  rocketTex,
  spawnRocketSmoke,
} from './rocket';
import { rocketGuide, stepRocket, type RocketBounds } from './rocketFlight';
import { holdRotor, releaseRotor } from './rotorSound';
import { playRocketShot } from './shotSound';
import type { Debris } from './debris';

type Hull = {
  id: number;
  alive: boolean;
  hp: number;
  score: number;
  heading: -1 | 1;
  lane: number;
  rx: number;
  since: number;
  phase: 'run' | 'aim';
  aimT: number;
  shotsLeft: number;
  burstWait: number;
  anim: number;
  muzzle: number;
  /** Какой подвес дал последний выстрел — для вспышки. */
  flashPod: number;
  /** Индекс группы в карманах. Звено считает только своих. */
  pocket: number;
  x: number;
  y: number;
};

type Rocket = {
  x: number;
  y: number;
  angle: number;
  spread: number;
  aimX: number;
  aimY: number;
  speed: number;
  elapsed: number;
  puffMs: number;
  image: Phaser.GameObjects.Image;
  smoke: Phaser.GameObjects.Particles.ParticleEmitter;
};

type Pocket = {
  group: HelicopterGroup;
  sent: number;
  nextAt: number;
  primed: boolean;
};

type Ink = { x0: number; y0: number; x1: number; y1: number };

const deathDepth = 2.05;

/**
 * Вертолёт в полосе неба. Едет поперёк, как танк: каждые 20% ширины
 * зависает, пускает две ракеты и снова едет. На нуле — вспышка без остова.
 * Без flight на сцене один такой вертолёт. Звено не выходит, пока
 * жив чужой или одиночки ещё не выпущены. Пауза gap держит дистанцию.
 */
export class Helicopters {
  private readonly pockets: Pocket[];
  private units: Hull[] = [];
  private incoming: Rocket[] = [];
  private clock = 0;
  private frozen = false;
  private playerX = 0;
  private view: FrameLayout | null = null;
  private readonly pixels = new Map<number, ImageData>();
  private readonly ink = new Map<number, Ink>();
  private readonly scene: Phaser.Scene;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly debris: Debris;
  private readonly onKill: (points: number, rx: number, ry: number) => void;
  private readonly hpMul: number;
  private sceneCovers: readonly Cover[] = [];
  private spawnWaveDepth = 0;
  private tubeCursor = 0;
  private rotorOn = false;

  constructor(
    scene: Phaser.Scene,
    groups: readonly HelicopterGroup[],
    debris: Debris,
    onKill: (points: number, rx: number, ry: number) => void,
    hpMul = 1,
  ) {
    this.scene = scene;
    ensureRocket(scene);
    this.pockets = groups.map((group) => ({
      group,
      sent: 0,
      nextAt: 0,
      primed: false,
    }));
    this.debris = debris;
    this.onKill = onKill;
    this.hpMul = hpMul;
    this.bodies = scene.add.graphics().setDepth(2.15);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.dropRotor();
    });
  }

  freeze(): void {
    this.frozen = true;
    this.dropRockets();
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
    this.syncRotor();
  }

  /** Кто ещё не вылетел. Очередь группы закрыта. */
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
    clock: number;
    pockets: { sent: number; nextAt: number }[];
    units: {
      hp: number;
      heading: -1 | 1;
      lane: number;
      rx: number;
      since: number;
      anim: number;
      pocket: number;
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
          pocket: hull.pocket,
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
    let seq = 1;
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
      const pocket = readNum(saved.pocket);
      if (hp === null || lane === null || rx === null || hp <= 0) {
        continue;
      }
      units.push({
        id: seq,
        alive: true,
        hp,
        score: heliSpec.score,
        heading,
        lane,
        rx,
        since: since ?? 0,
        phase: 'run',
        aimT: 0,
        shotsLeft: 0,
        burstWait: 0,
        anim: anim ?? 0,
        muzzle: 0,
        flashPod: 0,
        pocket: pocket === null ? 0 : Math.max(0, Math.floor(pocket)),
        x: 0,
        y: 0,
      });
      seq += 1;
    }
    this.units = units;
    this.syncRotor();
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
    this.syncRotor();
    this.place(view);
  }

  arrive(
    delta: number,
    _view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    if (this.frozen) {
      return [];
    }
    const landed: FlightArrival[] = [];
    const pending: Rocket[] = [];
    const bounds = this.rocketBounds();
    for (const shot of this.incoming) {
      const pose = stepRocket(shot, delta, blocks, bounds);
      shot.puffMs -= delta;
      if (shot.puffMs <= 0) {
        shot.puffMs = 22;
        const backX = -Math.cos(shot.angle);
        const backY = -Math.sin(shot.angle);
        puffRocketSmoke(shot.smoke, shot.x + backX * 12, shot.y + backY * 12);
      }
      if (!pose.arrived) {
        pending.push(shot);
      } else {
        playBurst(this.scene, pose.x, pose.y);
        shot.smoke.stop();
        this.scene.time.delayedCall(700, () => {
          shot.smoke.destroy();
        });
        shot.image.destroy();
        landed.push({
          x: pose.x,
          y: pose.y,
          section: pose.section,
          arrived: true,
        });
      }
    }
    this.incoming = pending;
    return landed;
  }

  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    const out: ShotFace[] = [];
    const sky = this.view?.sky;
    for (const hull of this.units) {
      if (!hull.alive) {
        continue;
      }
      const body = this.bodyBox(hull);
      const foot = hull.y;
      const depth =
        sky === undefined
          ? undefined
          : 2.05 + ((hull.y - sky.y) / Math.max(1, sky.height)) * 0.35;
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
    const marks = [...this.units].sort((a, b) => a.y - b.y);
    for (const hull of marks) {
      if (hull.alive) {
        this.stamp(gfx, hull, covers);
      }
    }
    for (const hull of this.units) {
      if (hull.muzzle <= 0) {
        continue;
      }
      const pod = heliSpec.tubes[hull.flashPod];
      if (pod) {
        const at = this.tubeAt(hull, pod);
        if (!pointHidden(at.x, at.y, hull.y, covers)) {
          this.flash(gfx, at.x, at.y);
        }
      }
    }
  }

  drawBullets(
    _gfx: Phaser.GameObjects.Graphics,
    _view: FrameLayout,
    _blocks: readonly FlightBlock[],
  ): void {
    for (const shot of this.incoming) {
      shot.image.setPosition(shot.x, shot.y);
      shot.image.setRotation(shot.angle);
      shot.image.setVisible(true);
      shot.smoke.setDepth(4.1);
    }
  }

  private countAlive(): number {
    return this.units.filter((hull) => hull.alive).length;
  }

  /** Петля, пока хотя бы одна машина в небе. */
  private syncRotor(): void {
    if (this.countAlive() === 0) {
      this.dropRotor();
      return;
    }
    if (this.rotorOn) {
      return;
    }
    if (!holdRotor(this.scene)) {
      return;
    }
    this.rotorOn = true;
  }

  private dropRotor(): void {
    if (!this.rotorOn) {
      return;
    }
    this.rotorOn = false;
    releaseRotor();
  }

  private spawn(view: FrameLayout): void {
    for (let index = 0; index < this.pockets.length; index += 1) {
      const pocket = this.pockets[index];
      if (!pocket) {
        continue;
      }
      const gate = pocket.group.afterWaves ?? 2;
      if (this.spawnWaveDepth < gate) {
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
      if (this.clock < pocket.nextAt) {
        continue;
      }
      if (!this.roomFor(index)) {
        continue;
      }
      this.units.push(this.hull(index, view));
      pocket.sent += 1;
      pocket.nextAt = this.clock + waitMs(pocket.group.gap);
    }
  }

  /** Предыдущая группа списка уже вылетела. */
  private earlierSent(index: number): boolean {
    const prev = this.pockets[index - 1];
    if (!prev) {
      return true;
    }
    return prev.sent >= prev.group.count;
  }

  /** Первый вылет волны: hold, если задан, иначе gap. */
  private opening(group: HelicopterGroup): Wait {
    return group.hold ?? group.gap;
  }

  /**
   * Одиночка — пока на сцене нет другого без звена и нет звена.
   * Звено — когда чужих уже нет и одиночки выпущены.
   */
  private roomFor(index: number): boolean {
    const group = this.pockets[index]?.group;
    if (!group) {
      return false;
    }
    if (!this.grouped(group)) {
      return this.soloAlive() < heliCap && this.flightAlive() === 0;
    }
    if (this.outsiders(index) > 0 || this.soloLeft(index)) {
      return false;
    }
    return this.aliveOf(index) < this.capOf(group);
  }

  /** Своих в небе. */
  private aliveOf(index: number): number {
    let alive = 0;
    for (const hull of this.units) {
      if (hull.alive && hull.pocket === index) {
        alive += 1;
      }
    }
    return alive;
  }

  /** Живые без звена, со всех групп. */
  private soloAlive(): number {
    let alive = 0;
    for (const hull of this.units) {
      if (hull.alive && !this.pocketGrouped(hull.pocket)) {
        alive += 1;
      }
    }
    return alive;
  }

  /** Живые из любого звена. */
  private flightAlive(): number {
    let alive = 0;
    for (const hull of this.units) {
      if (hull.alive && this.pocketGrouped(hull.pocket)) {
        alive += 1;
      }
    }
    return alive;
  }

  /** Живые не из этой группы. */
  private outsiders(index: number): number {
    let alive = 0;
    for (const hull of this.units) {
      if (hull.alive && hull.pocket !== index) {
        alive += 1;
      }
    }
    return alive;
  }

  /** Одиночки, которые ещё не вышли. Звено их не обгоняет. */
  private soloLeft(index: number): boolean {
    for (let i = 0; i < this.pockets.length; i += 1) {
      if (i === index) {
        continue;
      }
      const pocket = this.pockets[i];
      if (!pocket || this.grouped(pocket.group)) {
        continue;
      }
      if (pocket.sent < pocket.group.count) {
        return true;
      }
    }
    return false;
  }

  private pocketGrouped(index: number): boolean {
    const group = this.pockets[index]?.group;
    return group ? this.grouped(group) : false;
  }

  /** Звено — несколько своих сразу. Один и без поля — одиночка. */
  private grouped(group: HelicopterGroup): boolean {
    const flight = group.flight;
    return flight !== undefined && Math.floor(flight) > 1;
  }

  /** Сколько звено держит сразу. Одиночке потолок не нужен. */
  private capOf(group: HelicopterGroup): number {
    const flight = group.flight;
    if (flight === undefined) {
      return heliCap;
    }
    const asked = Math.floor(flight);
    return asked > 0 ? asked : heliCap;
  }

  private hull(index: number, view: FrameLayout): Hull {
    const group = this.pockets[index]?.group;
    const band = group?.band ?? { far: 0, near: 1 };
    const heading: -1 | 1 = Math.random() < 0.5 ? 1 : -1;
    const half = this.margin(view);
    const span = Math.max(0, band.near - band.far);
    const lane = band.far + Math.random() * span;
    return {
      id: this.units.length + 1,
      alive: true,
      hp: scaleHp(heliSpec.hp, this.hpMul),
      score: heliSpec.score,
      heading,
      lane,
      rx: heading > 0 ? -half : 1 + half,
      since: 0,
      phase: 'run',
      aimT: 0,
      shotsLeft: 0,
      burstWait: 0,
      anim: 0,
      muzzle: 0,
      flashPod: 0,
      pocket: index,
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
    const step = heliSpec.speed * (delta / 1000);
    const span = this.inkRxBounds(hull, view);
    const onScreen = hull.rx >= span.min && hull.rx <= span.max;
    if (onScreen) {
      hull.since += step;
      if (hull.since >= heliSpec.shotSpan) {
        this.syncHull(hull, view);
        if (this.podsOpen(hull, covers)) {
          hull.since -= heliSpec.shotSpan;
          hull.phase = 'aim';
          hull.aimT = 0;
          hull.shotsLeft = heliSpec.shot.burst;
          hull.burstWait = 0;
          return;
        }
      }
    }
    hull.rx += hull.heading * step;
    const edge = this.inkRxBounds(hull, view);
    const past =
      (hull.heading > 0 && hull.rx > edge.max) ||
      (hull.heading < 0 && hull.rx < edge.min);
    if (past) {
      hull.rx = Math.min(edge.max, Math.max(edge.min, hull.rx));
      hull.heading = hull.heading > 0 ? -1 : 1;
      hull.since = 0;
    }
    hull.anim += delta;
  }

  private aim(hull: Hull, delta: number, view: FrameLayout): void {
    const span = this.inkRxBounds(hull, view);
    hull.rx = Math.min(span.max, Math.max(span.min, hull.rx));
    hull.anim += delta;
    hull.aimT += delta;
    const shotAt = heliSpec.holdMs;
    if (hull.aimT >= shotAt && hull.shotsLeft > 0) {
      hull.burstWait -= delta;
      if (hull.burstWait <= 0 && this.launch(hull, view)) {
        hull.shotsLeft -= 1;
        hull.burstWait = hull.shotsLeft > 0 ? heliSpec.shot.gapMs : 0;
      }
    }
    if (hull.aimT >= shotAt * 2 && hull.muzzle <= 0 && hull.shotsLeft <= 0) {
      hull.phase = 'run';
    }
  }

  private launch(hull: Hull, view: FrameLayout): boolean {
    this.syncHull(hull, view);
    if (!this.podsOpen(hull, this.sceneCovers)) {
      return false;
    }
    const podIndex = this.tubeCursor % heliSpec.tubes.length;
    const tube = heliSpec.tubes[podIndex];
    this.tubeCursor += 1;
    hull.flashPod = podIndex;
    const from = this.tubeAt(hull, tube);
    const to = { x: this.playerX, y: soldierBodyY(view.track) };
    const span = view.width / frame.width;
    const speed = rocketGuide.speed * span;
    const along = Math.atan2(to.y - from.y, to.x - from.x);
    const angle = along + tube.spread;
    const image = this.scene.add.image(from.x, from.y, rocketTex);
    image.setOrigin(0.5, 0.5);
    image.setScale(rocketSpriteScale);
    image.setRotation(angle);
    image.setDepth(4.15);
    image.setVisible(false);
    const smoke = spawnRocketSmoke(this.scene);
    smoke.setDepth(4.1);
    this.incoming.push({
      x: from.x,
      y: from.y,
      angle,
      spread: tube.spread,
      aimX: to.x,
      aimY: to.y,
      speed,
      elapsed: 0,
      puffMs: 0,
      image,
      smoke,
    });
    hull.muzzle = heliSpec.flashMs;
    playRocketShot(this.scene);
    return true;
  }

  private rocketBounds(): RocketBounds {
    const v = this.view;
    const pad = 16;
    if (!v) {
      return {
        minX: pad,
        maxX: 800,
        minY: pad,
        maxY: 400,
        climbFloorY: 90,
      };
    }
    return {
      minX: pad,
      maxX: v.width - pad,
      minY: v.sky.y + pad,
      maxY: v.track.y + v.track.height - pad,
      climbFloorY: v.sky.y + 40,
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
    this.fell(hull.score, x, y);
  }

  private burst(hull: Hull): void {
    const nose = this.local(hull, heliSpec.deathNose.x, heliSpec.deathNose.y);
    const body = this.local(hull, heliSpec.deathBody.x, heliSpec.deathBody.y);
    deathBlast(this.scene, nose, body, 0.85, deathDepth);
  }

  private podsOpen(hull: Hull, covers: readonly Cover[]): boolean {
    for (const tube of heliSpec.tubes) {
      const at = this.tubeAt(hull, tube);
      if (!pointHidden(at.x, at.y, hull.y, covers)) {
        return true;
      }
    }
    return false;
  }

  private sparkHit(hull: Hull, atX: number, atY: number): void {
    const at = this.sparkPoint(hull, atX, atY);
    this.debris.burst(at.x, at.y, 'spark', false, 'field');
  }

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
    return {
      x: hull.x,
      y: hull.y - (heliSpec.walkSole * heliSpec.walkScale) / 2,
    };
  }

  private fell(points: number, x: number, y: number): void {
    const field = this.view?.field;
    if (!field) {
      this.onKill(points, 0.5, 0.35);
      return;
    }
    const share = fieldShare(field, x, y);
    this.onKill(points, share.rx, 0.35);
  }

  private margin(view: FrameLayout): number {
    const half = (heliSpec.frameW * heliSpec.walkScale) / 2;
    return half / Math.max(1, view.field.width);
  }

  /**
   * Допустимый rx, чтобы контур ink целиком был в поле.
   * Зависит от кадра, разворота и фазы — не от текущего rx.
   */
  private inkRxBounds(
    hull: Hull,
    view: FrameLayout,
  ): { min: number; max: number } {
    const field = view.field;
    const w = Math.max(1, field.width);
    const sky = view.sky;
    const roof = sky.y + this.rotorClearance();
    const floor = sky.y + sky.height;
    const laneY = sky.y + hull.lane * sky.height;
    const cx = field.x + hull.rx * w;
    hull.x = Math.round(cx);
    hull.y = Math.round(Math.min(floor, Math.max(roof, laneY)));
    const body = this.bodyBox(hull);
    const dLeft = body.left - cx;
    const dRight = body.right - cx;
    return {
      min: -dLeft / w,
      max: (w - dRight) / w,
    };
  }

  private place(view: FrameLayout): void {
    const field = view.field;
    const sky = view.sky;
    const roof = sky.y + this.rotorClearance();
    const floor = sky.y + sky.height;
    for (const hull of this.units) {
      hull.x = Math.round(field.x + hull.rx * field.width);
      const y = sky.y + hull.lane * sky.height;
      hull.y = Math.round(Math.min(floor, Math.max(roof, y)));
    }
  }

  /** Винт выше полозьев. Выше этой точки верх кадра его срезает. */
  private rotorClearance(): number {
    const walk = heliSpec.walkSole * heliSpec.walkScale;
    const aim = heliSpec.fireSole * heliSpec.fireScale;
    return Math.ceil(Math.max(walk, aim));
  }

  private syncHull(_hull: Hull, view: FrameLayout): void {
    this.place(view);
  }

  /** Низ полозьев в hull.y, по центру ink — ход и выстрел в одной точке. */
  private placement(hull: Hull): {
    scale: number;
    fw: number;
    fh: number;
    left: number;
    top: number;
    flip: boolean;
    foot: number;
  } {
    const index = this.pose(hull);
    const aiming = hull.phase === 'aim';
    const scale = aiming ? heliSpec.fireScale : heliSpec.walkScale;
    const solePx = aiming ? heliSpec.fireSole : heliSpec.walkSole;
    const fw = heliSpec.frameW;
    const fh = heliSpec.frameH;
    const flip = hull.phase === 'run' && hull.heading < 0;
    const data = this.frameData(index);
    const ink = data ? this.frameInk(data, index) : null;
    let anchorX = fw / 2;
    if (ink) {
      anchorX = (ink.x0 + ink.x1 + 1) / 2;
    }
    if (flip) {
      anchorX = fw - anchorX;
    }
    const left = Math.round(hull.x - anchorX * scale);
    const top = Math.round(hull.y - solePx * scale);
    return { scale, fw, fh, left, top, flip, foot: hull.y };
  }

  private tubeAt(
    hull: Hull,
    tube: { x: number; y: number },
  ): { x: number; y: number } {
    return this.local(hull, tube.x, tube.y);
  }

  private local(hull: Hull, px: number, py: number): { x: number; y: number } {
    const place = this.placement(hull);
    const srcX = place.flip ? place.fw - 1 - px : px;
    const s = place.scale;
    return {
      x: place.left + (srcX + 0.5) * s,
      y: place.top + (py + 0.5) * s,
    };
  }

  private bodyBox(hull: Hull): HitBox {
    const place = this.placement(hull);
    const index = this.pose(hull);
    const data = this.frameData(index);
    const ink = data ? this.frameInk(data, index) : null;
    if (!ink) {
      return centerBox(
        hull.x,
        hull.y - (heliSpec.walkSole * heliSpec.walkScale) / 2,
        96 * place.scale,
        36 * place.scale,
      );
    }
    const x0 = place.flip ? place.fw - 1 - ink.x1 : ink.x0;
    const x1 = place.flip ? place.fw - 1 - ink.x0 : ink.x1;
    const s = place.scale;
    return {
      left: place.left + x0 * s,
      right: place.left + (x1 + 1) * s,
      top: place.top + ink.y0 * s,
      bottom: place.top + (ink.y1 + 1) * s,
    };
  }

  private pose(hull: Hull): number {
    const step = Math.floor(hull.anim / heliSpec.animMs);
    if (hull.phase === 'aim') {
      const n = heliSpec.fireFrames;
      return heliSpec.walkFrames + (((step % n) + n) % n);
    }
    const n = heliSpec.walkFrames;
    return ((step % n) + n) % n;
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
    this.paint(gfx, hull, sheet, covers);
  }

  private paint(
    gfx: Phaser.GameObjects.Graphics,
    hull: Hull,
    sheet: ImageData,
    covers: readonly Cover[],
  ): void {
    const place = this.placement(hull);
    const fw = place.fw;
    const fh = place.fh;
    const s = place.scale;
    const left = place.left;
    const top = place.top;
    const foot = place.foot;
    const flip = place.flip;
    for (let dy = 0; dy < fh; dy += 1) {
      const destY = top + Math.round(dy * s);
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
        const px = left + Math.round(dx * s);
        if (pointHidden(px + 0.5, destY + 0.5, foot, covers)) {
          flush();
          continue;
        }
        const color =
          ((sheet.data[i] ?? 0) << 16) |
          ((sheet.data[i + 1] ?? 0) << 8) |
          (sheet.data[i + 2] ?? 0);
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

  private opaque(hull: Hull, x: number, y: number): boolean {
    const index = this.pose(hull);
    const sheet = this.frameData(index);
    if (!sheet) {
      return false;
    }
    const place = this.placement(hull);
    const s = place.scale;
    const dx = Math.floor((x - place.left) / s);
    const dy = Math.floor((y - place.top) / s);
    if (dx < 0 || dy < 0 || dx >= place.fw || dy >= place.fh) {
      return false;
    }
    const srcX = place.flip ? place.fw - 1 - dx : dx;
    const i = (dy * place.fw + srcX) * 4;
    return (sheet.data[i + 3] ?? 0) >= 16;
  }

  private frameData(index: number): ImageData | null {
    const cached = this.pixels.get(index);
    if (cached) {
      return cached;
    }
    const isFire = index >= heliSpec.walkFrames;
    let source: CanvasImageSource | null = null;
    let cutX = 0;
    let cutY = 0;
    let cutW: number = heliSpec.frameW;
    let cutH: number = heliSpec.frameH;
    if (isFire) {
      if (!this.scene.textures.exists(heliSpec.fire.key)) {
        return null;
      }
      const sub = index - heliSpec.walkFrames;
      const frame = this.scene.textures.get(heliSpec.fire.key).get(sub);
      source = frame.source.image as CanvasImageSource;
      cutX = frame.cutX;
      cutY = frame.cutY;
      cutW = frame.cutWidth;
      cutH = frame.cutHeight;
    } else if (this.scene.textures.exists(heliSpec.walk.key)) {
      const frame = this.scene.textures.get(heliSpec.walk.key).get(index);
      source = frame.source.image as CanvasImageSource;
      cutX = frame.cutX;
      cutY = frame.cutY;
      cutW = frame.cutWidth;
      cutH = frame.cutHeight;
    }
    if (!source) {
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = heliSpec.frameW;
    canvas.height = heliSpec.frameH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, cutX, cutY, cutW, cutH, 0, 0, cutW, cutH);
    const data = ctx.getImageData(0, 0, heliSpec.frameW, heliSpec.frameH);
    if (heliSpec.facesLeft && !isFire) {
      this.flipHorizontal(data);
    }
    if (isFire) {
      this.stripPodMarker(data);
    }
    this.pixels.set(index, data);
    return data;
  }

  private stripPodMarker(data: ImageData): void {
    const mark = heliSpec.podMarker;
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

  private frameInk(sheet: ImageData, index: number): Ink | null {
    const cached = this.ink.get(index);
    if (cached) {
      return cached;
    }
    const ink = frameInk(
      sheet.data,
      heliSpec.frameW,
      heliSpec.frameH,
      heliSpec.frameW,
      0,
    );
    if (!ink) {
      return null;
    }
    this.ink.set(index, ink);
    return ink;
  }

  private flash(gfx: Phaser.GameObjects.Graphics, x: number, y: number): void {
    gfx.fillStyle(0xff6a1a, 1);
    gfx.fillCircle(x, y, 6);
    gfx.fillStyle(0xffe8a0, 1);
    gfx.fillCircle(x, y, 3);
  }

  private dropRockets(): void {
    for (const shot of this.incoming) {
      shot.smoke.stop();
      shot.smoke.destroy();
      shot.image.destroy();
    }
    this.incoming.length = 0;
  }
}
