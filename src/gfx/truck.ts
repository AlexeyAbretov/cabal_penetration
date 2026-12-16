import Phaser from 'phaser';
import {
  arcPoint,
  centerBox,
  circleHitsRect,
  flightSample,
  segmentHitsBlock,
  type FlightArrival,
  type FlightBlock,
  type HitBox,
} from '../hit';
import { enemyBar, frame, grenade, volley } from '../constants';
import { scaleHp } from '../difficulty';
import { readNum, readRecord } from '../fieldSnapshot';
import { pointHidden, shotFace, type Cover, type ShotFace } from '../cover';
import {
  belowHorizon,
  fieldShare,
  soldierBodyY,
  type FrameLayout,
} from '../layout';
import { ejectCasing } from '../casing';
import { palette } from '../palette';
import { truckDrive, truckWreck } from '../truckSheet';
import { truckSpec } from '../truckSpec';
import {
  ensureVolleyFlightBullet,
  volleyFlightBullet,
} from '../volleyFlightBullet';
import type { Debris } from './debris';
import { deathBlast } from './deathBlast';
import { frameInk } from './frameInk';
import { playBurst } from './burst';
import { SheetBurn } from './sheetBurn';
import {
  ensureRocket,
  puffRocketSmoke,
  rocketSpriteScale,
  rocketTex,
  spawnRocketSmoke,
} from './rocket';
import { playBtrShot, playRocketShot } from './shotSound';

/** Пулемёт, пауза, ракеты, стоянка до хода. */
type ShotKind = 'guns' | 'burst' | 'rockets' | 'hold';

type Flash = 'guns' | 'salvo';

/** Корпус ещё цел под разрывами, потом остаётся обломком. */
type Corpse = 'break' | 'rest';

type Ink = { x0: number; y0: number; x1: number; y1: number };

type Place = {
  scale: number;
  fw: number;
  fh: number;
  left: number;
  top: number;
};

type Bullet = {
  elapsed: number;
  travelMs: number;
  fromX: number;
  fromY: number;
  aimX: number;
  image: Phaser.GameObjects.Image;
};

type Arc = {
  elapsed: number;
  travelMs: number;
  fromX: number;
  fromY: number;
  ctrlX: number;
  ctrlY: number;
  toX: number;
  toY: number;
  x: number;
  y: number;
  angle: number;
  image: Phaser.GameObjects.Image;
  smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  puffMs: number;
};

type TruckTune = {
  hp: number;
  score: number;
  gapMs: number;
  stillMs: number;
  periodMs: number;
  grenade: number;
};

type Spot = { x: number; y: number };

/**
 * Босс дока на последней картинке.
 * Входит справа и уже стреляет. Едет за край, там разворачивается.
 * Два ствола бьют вместе три раза. Потом восемь шахт пускают
 * по одной ракете, дуги расходятся по дорожке.
 * На нуле разрывы по корпусу. Обломки остаются на бетоне.
 */
export class Truck {
  private readonly scene: Phaser.Scene;
  private readonly boss: TruckTune;
  private readonly debris: Debris;
  private readonly onDown: (points: number, rx: number, ry: number) => void;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly fire: SheetBurn;
  private readonly maxHp: number;
  private readonly frames = new Map<number, ImageData>();
  private wreckPixels: ImageData | null = null;
  private readonly inks = new Map<string, Ink>();

  private view: FrameLayout | null = null;
  private playerX = 0;
  private awake = false;
  private dead = false;
  private frozen = false;
  private hp = 0;
  /** -1 нос влево, как на листе. 1 нос вправо, лист зеркалится. */
  private heading: -1 | 1 = -1;
  private rx = 0;
  private x = 0;
  private y = 0;
  private anim = 0;
  private pose = 0;
  private shot: ShotKind = 'guns';
  private shotLeft = 0;
  private roundsLeft = 0;
  private roundWait = 0;
  /** Первый залп пулемёта уже был: дальше корпус встаёт. */
  private opened = false;
  /** Стоит, пока не кончится пауза после ракет. */
  private halted = false;
  private flash: Flash | null = null;
  private flashLeft = 0;
  private bullets: Bullet[] = [];
  private arcs: Arc[] = [];
  private corpse: Corpse | null = null;
  private burstAt = 0;
  private burstLeft = 0;
  private hullSpots: Spot[] | null = null;
  private hullPops: Spot[] = [];
  private scored = false;

  constructor(
    scene: Phaser.Scene,
    boss: TruckTune,
    debris: Debris,
    onDown: (points: number, rx: number, ry: number) => void,
    hpMul = 1,
  ) {
    this.scene = scene;
    this.boss = boss;
    this.debris = debris;
    this.onDown = onDown;
    this.maxHp = scaleHp(boss.hp, hpMul);
    this.hp = this.maxHp;
    ensureRocket(scene);
    ensureVolleyFlightBullet(scene);
    this.bodies = scene.add.graphics().setDepth(truckSpec.depth);
    this.bar = scene.add.graphics().setDepth(truckSpec.barDepth);
    this.fire = new SheetBurn(scene, truckSpec.depth + 0.08);
  }

  downed(): boolean {
    return this.corpse !== null;
  }

  pending(): boolean {
    return !this.awake && !this.dead;
  }

  fighting(): boolean {
    return this.awake && !this.dead;
  }

  /**
   * Дальняя пехота и её трупы не рисуются поверх корпуса.
   * Ближе подошвы труп остаётся сверху.
   */
  shield(): Cover | null {
    if (!this.fighting() && this.corpse === null) {
      return null;
    }
    return {
      box: this.bodyBox(),
      sole: this.y,
      opaque: (x, y) => this.opaque(x, y),
    };
  }

  /** Гибель идёт, очки ещё не пришли. */
  dying(): boolean {
    return this.dead && !this.scored;
  }

  /** Сразу на нуле. Гибель та же, что от попадания. */
  slay(): void {
    if (!this.fighting()) {
      return;
    }
    this.wound(this.hp > 0 ? this.hp : 1, this.x, this.y);
  }

  wake(): void {
    if (!this.pending()) {
      return;
    }
    const view = this.view;
    this.awake = true;
    this.dead = false;
    this.hp = this.maxHp;
    this.heading = -1;
    this.rx = view ? 1 + this.margin(view) : 1.2;
    this.anim = 0;
    this.pose = 0;
    this.shot = 'guns';
    this.shotLeft = this.boss.periodMs;
    this.roundsLeft = 0;
    this.roundWait = 0;
    this.opened = false;
    this.halted = false;
    this.flash = null;
    this.flashLeft = 0;
  }

  freeze(): void {
    this.frozen = true;
    this.dropShots();
  }

  /**
   * Дым обломков. Победа шаг боя не зовёт.
   * Языки и так идут от часов сцены.
   */
  linger(delta: number): void {
    if (this.corpse === null) {
      return;
    }
    this.fire.step(delta);
  }

  bind(view: FrameLayout): void {
    this.view = view;
    if (this.fighting() || this.corpse) {
      this.place(view);
    }
  }

  step(
    delta: number,
    view: FrameLayout,
    playerX: number,
    _covers: readonly Cover[],
  ): void {
    this.view = view;
    this.playerX = playerX;
    if (this.corpse) {
      this.stepCorpse(delta, view);
      this.fire.step(delta);
      return;
    }
    if (this.fighting() && !this.frozen) {
      this.cruise(delta, view);
      this.place(view);
      this.arm(delta, view);
      return;
    }
    if (this.fighting()) {
      this.place(view);
    }
  }

  arrive(
    delta: number,
    _view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    if (this.frozen) {
      return [];
    }
    return [
      ...this.stepBullets(delta, blocks),
      ...this.stepArcs(delta, blocks),
    ];
  }

  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    if (!this.fighting()) {
      return [];
    }
    const body = this.bodyBox();
    return [
      shotFace(
        this.bodies,
        body,
        (x, y) => this.opaque(x, y) && !pointHidden(x, y, this.y, covers),
        (x, y) => {
          this.wound(amount, x, y);
        },
        this.y,
      ),
    ];
  }

  blast(x: number, y: number, covers: readonly Cover[]): void {
    if (!this.fighting()) {
      return;
    }
    const body = this.bodyBox();
    if (!circleHitsRect(x, y, grenade.blastRadius, body)) {
      return;
    }
    const cx = (body.left + body.right) / 2;
    const cy = (body.top + body.bottom) / 2;
    if (pointHidden(cx, cy, this.y, covers)) {
      return;
    }
    this.wound(this.boss.grenade, cx, cy);
  }

  draw(covers: readonly Cover[]): void {
    const gfx = this.bodies;
    gfx.clear();
    this.bar.clear();
    const live = this.fighting() || this.corpse === 'break';
    const wreck = this.corpse === 'rest';
    if (live || wreck) {
      this.paint(gfx, covers);
    }
    if (this.fighting()) {
      this.paintFlash(gfx, covers);
      this.paintBar();
    }
    if (this.corpse) {
      this.fire.draw();
    }
  }

  drawBullets(
    _gfx: Phaser.GameObjects.Graphics,
    _view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void {
    for (const shot of this.bullets) {
      const to = this.bulletEnd(shot);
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
    for (const shot of this.arcs) {
      shot.image.setPosition(shot.x, shot.y);
      shot.image.setRotation(shot.angle);
      shot.image.setVisible(true);
      shot.smoke.setDepth(4.1);
    }
  }

  note(): unknown {
    if (!this.awake && !this.dead) {
      return { awake: false, dead: false };
    }
    if (this.dead) {
      return {
        awake: false,
        dead: true,
        wreck: this.corpse,
        rx: this.rx,
        heading: this.heading,
        burstAt: this.burstAt,
        burstLeft: this.burstLeft,
        scored: this.scored,
      };
    }
    return {
      awake: true,
      dead: false,
      hp: this.hp,
      rx: this.rx,
      heading: this.heading,
      anim: this.anim,
      pose: this.pose,
      shot: this.shot,
      shotLeft: this.shotLeft,
      roundsLeft: this.roundsLeft,
      roundWait: this.roundWait,
      opened: this.opened,
      halted: this.halted,
    };
  }

  recall(data: unknown): void {
    const row = readRecord(data);
    if (!row) {
      return;
    }
    if (row.dead === true) {
      this.awake = false;
      this.dead = true;
      this.restoreCorpse(row);
      return;
    }
    if (row.awake !== true) {
      return;
    }
    const hp = readNum(row.hp);
    const rx = readNum(row.rx);
    const shotLeft = readNum(row.shotLeft);
    const roundsLeft = readNum(row.roundsLeft);
    const roundWait = readNum(row.roundWait);
    const anim = readNum(row.anim);
    const pose = readNum(row.pose);
    this.awake = true;
    this.dead = false;
    this.hp = hp !== null && hp > 0 ? hp : this.maxHp;
    this.rx = rx ?? this.rx;
    this.heading = row.heading === 1 ? 1 : -1;
    this.anim = anim ?? 0;
    this.pose = pose !== null ? Math.max(0, Math.floor(pose)) : 0;
    this.shot = this.shotOf(row.shot);
    this.shotLeft = shotLeft !== null ? Math.max(0, shotLeft) : 0;
    this.roundsLeft =
      roundsLeft !== null ? Math.max(0, Math.floor(roundsLeft)) : 0;
    this.roundWait = roundWait !== null ? Math.max(0, roundWait) : 0;
    this.opened = row.opened === true;
    this.halted = row.halted === true;
  }

  private cruise(delta: number, view: FrameLayout): void {
    if (this.halted) {
      return;
    }
    const step = truckSpec.speed * (delta / 1000);
    this.rx += this.heading * step;
    const edge = this.margin(view);
    if (this.heading < 0 && this.rx < -edge) {
      this.heading = 1;
    } else if (this.heading > 0 && this.rx > 1 + edge) {
      this.heading = -1;
    }
    this.anim += delta;
    this.pose = Math.floor(this.anim / truckSpec.animMs) % truckSpec.frames;
  }

  private arm(delta: number, view: FrameLayout): void {
    this.flashLeft -= delta;
    if (this.shot === 'burst') {
      if (!this.clearToFire(view)) {
        return;
      }
      this.stepBurst(delta, view);
      return;
    }
    this.shotLeft -= delta;
    if (this.shotLeft > 0) {
      return;
    }
    if (this.shot === 'guns') {
      const stop = this.opened;
      if (stop ? !this.inside(view) : !this.clearToFire(view)) {
        return;
      }
      if (stop) {
        this.halted = true;
      }
      this.opened = true;
      this.shot = 'burst';
      this.roundsLeft = truckSpec.rounds;
      this.roundWait = 0;
      this.stepBurst(0, view);
      return;
    }
    if (this.shot === 'rockets') {
      if (!this.inside(view)) {
        return;
      }
      this.fireSalvo(view);
      this.halted = true;
      this.shot = 'hold';
      this.shotLeft = this.boss.stillMs;
      return;
    }
    this.halted = false;
    this.shot = 'guns';
    this.shotLeft = this.boss.periodMs;
  }

  /** Три залпа. В каждом оба ствола. */
  private stepBurst(delta: number, view: FrameLayout): void {
    this.roundWait -= delta;
    if (this.roundWait > 0) {
      return;
    }
    this.fireGuns(view);
    this.roundsLeft -= 1;
    if (this.roundsLeft > 0) {
      this.roundWait = truckSpec.burstGap;
      return;
    }
    this.shot = 'rockets';
    this.shotLeft = this.boss.gapMs;
  }

  /**
   * Оба ствола держат одну точку солдата.
   * Сдвиг от середины пары общий на весь полёт: зазор как между дулами.
   */
  private fireGuns(view: FrameLayout): void {
    const shots = truckSpec.guns.map((gun) => this.local(gun.x, gun.y));
    const midX =
      shots.reduce((sum, at) => sum + at.x, 0) / Math.max(1, shots.length);
    for (const from of shots) {
      this.launchBullet(view, from.x, from.y, from.x - midX);
    }
    this.flash = 'guns';
    this.flashLeft = truckSpec.flashMs;
  }

  /** По ракете из каждой шахты. Их восемь. */
  private fireSalvo(view: FrameLayout): void {
    const tubes = truckSpec.tubes;
    tubes.forEach((tube, index) => {
      const from = this.local(tube.x, tube.y);
      this.launchArc(view, from.x, from.y, index, tubes.length);
    });
    playRocketShot(this.scene);
    this.flash = 'salvo';
    this.flashLeft = truckSpec.flashMs;
  }

  /**
   * aimOff — сдвиг ствола от середины пары.
   * Он прибавляется к точке солдата и не меняется по пути.
   */
  private launchBullet(
    view: FrameLayout,
    fromX: number,
    fromY: number,
    aimOff: number,
  ): void {
    const track = view.track;
    const aimX =
      Phaser.Math.Clamp(this.playerX, track.x + 8, track.x + track.width - 8) +
      aimOff;
    const to = { x: aimX, y: soldierBodyY(track) };
    const dist = Math.hypot(to.x - fromX, to.y - fromY);
    const span = view.width / frame.width;
    const travelMs = Math.max(
      volley.minTravelMs,
      (dist / (volley.speed * span)) * 1000,
    );
    const angle = Math.atan2(to.y - fromY, to.x - fromX);
    const image = this.scene.add.image(fromX, fromY, volleyFlightBullet.key);
    image.setScale(
      volley.length / volleyFlightBullet.width,
      volley.thickness / volleyFlightBullet.height,
    );
    image.setDepth(4.2);
    image.setVisible(false);
    this.scene.textures
      .get(volleyFlightBullet.key)
      .setFilter(Phaser.Textures.FilterMode.NEAREST);
    ejectCasing(
      this.scene,
      fromX - Math.cos(angle) * 10,
      fromY - Math.sin(angle) * 10,
      angle,
      4.3,
      0.75,
      1,
      'rifle',
    );
    playBtrShot(this.scene);
    this.bullets.push({
      elapsed: 0,
      travelMs,
      fromX,
      fromY,
      aimX: to.x,
      image,
    });
  }

  private launchArc(
    view: FrameLayout,
    fromX: number,
    fromY: number,
    index: number,
    count: number,
  ): void {
    const field = view.field;
    const [x0, x1] = truckSpec.arcSpan;
    const span = x1 - x0;
    const slots = Math.max(1, count);
    const band = span / slots;
    const at = x0 + band * (index + 0.5);
    const share = Phaser.Math.Clamp(
      at + Phaser.Math.FloatBetween(-band * 0.35, band * 0.35),
      x0,
      x1,
    );
    const toX = field.x + share * field.width;
    const toY = soldierBodyY(view.track);
    const lift = Math.min(
      truckSpec.arcLift,
      Math.max(72, view.field.height * 0.4),
    );
    const ctrlX = (fromX + toX) / 2;
    const ctrlY = Math.max(view.sky.y + 12, Math.min(fromY, toY) - lift);
    const image = this.scene.add.image(fromX, fromY, rocketTex);
    image.setOrigin(0.5, 0.5);
    image.setScale(rocketSpriteScale);
    image.setDepth(4.15);
    image.setVisible(false);
    const smoke = spawnRocketSmoke(this.scene);
    smoke.setDepth(4.1);
    const angle = Math.atan2(ctrlY - fromY, ctrlX - fromX);
    image.setRotation(angle);
    this.arcs.push({
      elapsed: 0,
      travelMs: truckSpec.arcMs,
      fromX,
      fromY,
      ctrlX,
      ctrlY,
      toX,
      toY,
      x: fromX,
      y: fromY,
      angle,
      image,
      smoke,
      puffMs: 0,
    });
  }

  private stepBullets(
    delta: number,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    const landed: FlightArrival[] = [];
    const pending: Bullet[] = [];
    for (const shot of this.bullets) {
      shot.elapsed += delta;
      const to = this.bulletEnd(shot);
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
        continue;
      }
      shot.image.destroy();
      landed.push(pose);
    }
    this.bullets = pending;
    return landed;
  }

  private stepArcs(
    delta: number,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    const landed: FlightArrival[] = [];
    const pending: Arc[] = [];
    for (const shot of this.arcs) {
      const prevX = shot.x;
      const prevY = shot.y;
      shot.elapsed += delta;
      const t = Math.min(1, shot.elapsed / Math.max(1, shot.travelMs));
      const at = arcPoint(
        t,
        shot.fromX,
        shot.fromY,
        shot.ctrlX,
        shot.ctrlY,
        shot.toX,
        shot.toY,
      );
      const wall = segmentHitsBlock(prevX, prevY, at.x, at.y, blocks);
      shot.x = wall ? wall.x : at.x;
      shot.y = wall ? wall.y : at.y;
      shot.angle = Math.atan2(shot.y - prevY, shot.x - prevX);
      shot.puffMs -= delta;
      if (shot.puffMs <= 0) {
        shot.puffMs = 22;
        const backX = -Math.cos(shot.angle);
        const backY = -Math.sin(shot.angle);
        puffRocketSmoke(shot.smoke, shot.x + backX * 12, shot.y + backY * 12);
      }
      if (!wall && t < 1) {
        pending.push(shot);
        continue;
      }
      playBurst(this.scene, shot.x, shot.y);
      shot.smoke.stop();
      this.scene.time.delayedCall(700, () => {
        shot.smoke.destroy();
      });
      shot.image.destroy();
      landed.push({
        x: shot.x,
        y: shot.y,
        section: wall ? wall.section : null,
        arrived: true,
      });
    }
    this.arcs = pending;
    return landed;
  }

  private wound(amount: number, atX: number, atY: number): void {
    if (!this.fighting() || amount <= 0) {
      return;
    }
    this.hp -= amount;
    if (this.hp > 0) {
      this.spark(atX, atY);
      return;
    }
    this.hp = 0;
    this.dead = true;
    this.awake = false;
    this.flash = null;
    this.corpse = 'break';
    this.burstAt = 0;
    this.burstLeft = 0;
    this.dropShots();
    this.lightWreck();
  }

  private stepCorpse(delta: number, view: FrameLayout): void {
    this.place(view);
    if (this.corpse === 'break') {
      this.breakUp(delta);
      return;
    }
    this.settle();
  }

  /** Сразу обломки. Разрывы по руинам, корпус остаётся. */
  private breakUp(delta: number): void {
    this.burstLeft -= delta;
    if (this.burstLeft > 0) {
      return;
    }
    if (this.burstAt < truckSpec.breakCount) {
      this.popHull();
      this.burstAt += 1;
      this.burstLeft = truckSpec.breakGap;
      return;
    }
    this.corpse = 'rest';
    this.settle();
  }

  private popHull(): void {
    const spots = this.hullPoints();
    const first = this.pickHull(spots);
    const second = this.nearHull(spots, first);
    this.hullPops.push(first);
    deathBlast(
      this.scene,
      this.local(first.x, first.y),
      this.local(second.x, second.y),
      truckSpec.deathScale,
      truckSpec.depth + 0.2,
    );
  }

  private hullPoints(): readonly Spot[] {
    if (this.hullSpots) {
      return this.hullSpots;
    }
    const sheet = this.wreckData();
    if (!sheet) {
      return [];
    }
    const fw = truckSpec.frameW;
    const fh = truckSpec.frameH;
    const solid = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= fw || y >= fh) {
        return false;
      }
      const i = (y * fw + x) * 4;
      return (sheet.data[i + 3] ?? 0) >= 16;
    };
    const spots: Spot[] = [];
    for (let y = 8; y < fh - 8; y += 2) {
      for (let x = 0; x < fw; x += 2) {
        if (!solid(x, y)) {
          continue;
        }
        let near = 0;
        for (let oy = -2; oy <= 2; oy += 1) {
          for (let ox = -2; ox <= 2; ox += 1) {
            if (solid(x + ox, y + oy)) {
              near += 1;
            }
          }
        }
        if (near >= 15) {
          spots.push({ x, y });
        }
      }
    }
    this.hullSpots = spots;
    return spots;
  }

  private pickHull(spots: readonly Spot[]): Spot {
    const fallback = {
      x: truckSpec.frameW / 2,
      y: truckSpec.frameH / 2,
    };
    if (spots.length === 0) {
      return fallback;
    }
    const first = spots[Phaser.Math.Between(0, spots.length - 1)];
    if (!first || this.hullPops.length === 0) {
      return first ?? fallback;
    }
    let best = first;
    let bestD = -1;
    const tries = Math.min(12, spots.length);
    for (let i = 0; i < tries; i += 1) {
      const spot = spots[Phaser.Math.Between(0, spots.length - 1)];
      if (!spot) {
        continue;
      }
      let near = Infinity;
      for (const used of this.hullPops) {
        const dx = spot.x - used.x;
        const dy = spot.y - used.y;
        const dist = dx * dx + dy * dy;
        if (dist < near) {
          near = dist;
        }
      }
      if (near > bestD) {
        bestD = near;
        best = spot;
      }
    }
    return best;
  }

  private nearHull(spots: readonly Spot[], from: Spot): Spot {
    const nearMin = 8;
    const nearMax = 22;
    const pool: Spot[] = [];
    for (const spot of spots) {
      const dx = spot.x - from.x;
      const dy = spot.y - from.y;
      const dist = dx * dx + dy * dy;
      if (dist >= nearMin * nearMin && dist <= nearMax * nearMax) {
        pool.push(spot);
      }
    }
    if (pool.length === 0) {
      return from;
    }
    return pool[Phaser.Math.Between(0, pool.length - 1)] ?? from;
  }

  private settle(): void {
    if (this.scored) {
      return;
    }
    this.scored = true;
    const field = this.view?.field;
    if (!field) {
      this.onDown(this.boss.score, this.rx, 0.5);
      return;
    }
    const share = fieldShare(field, this.x, this.y);
    this.onDown(this.boss.score, share.rx, share.ry);
  }

  private spark(atX: number, atY: number): void {
    const at = this.opaque(atX, atY)
      ? { x: atX, y: atY }
      : { x: this.x, y: this.y };
    this.debris.burst(at.x, at.y, 'spark', false, 'field');
  }

  private restoreCorpse(row: Record<string, unknown>): void {
    const wreck = row.wreck;
    if (wreck !== 'break' && wreck !== 'rest') {
      return;
    }
    const rx = readNum(row.rx);
    const burstAt = readNum(row.burstAt);
    const burstLeft = readNum(row.burstLeft);
    this.corpse = wreck;
    this.rx = rx ?? this.rx;
    this.heading = row.heading === 1 ? 1 : -1;
    this.burstAt = burstAt !== null ? Math.max(0, Math.floor(burstAt)) : 0;
    this.burstLeft = burstLeft ?? 0;
    this.scored = row.scored === true;
  }

  private shotOf(value: unknown): ShotKind {
    if (
      value === 'burst' ||
      value === 'rockets' ||
      value === 'hold' ||
      value === 'guns'
    ) {
      return value;
    }
    return 'guns';
  }

  private margin(view: FrameLayout): number {
    return this.halfSpan(view) + 0.02;
  }

  /** Половина корпуса в долях ширины поля. */
  private halfSpan(view: FrameLayout): number {
    const half = (truckSpec.frameW * truckSpec.scale) / 2;
    return half / Math.max(1, view.field.width);
  }

  /** Весь корпус на бетоне. */
  private inside(view: FrameLayout): boolean {
    const span = this.halfSpan(view);
    return this.rx >= span && this.rx <= 1 - span;
  }

  /**
   * Очередь на ходу. На выезде и за кадром её нет.
   * На входе с края можно.
   */
  private clearToFire(view: FrameLayout): boolean {
    if (this.inside(view)) {
      return true;
    }
    const span = this.halfSpan(view);
    if (this.heading < 0) {
      return this.rx > 1 - span && this.rx < 1 + span;
    }
    return this.rx > -span && this.rx < span;
  }

  private place(view: FrameLayout): void {
    const field = view.field;
    this.x = Math.round(field.x + this.rx * field.width);
    this.y = Math.round(field.y + belowHorizon(truckSpec.sole, field));
    if (this.corpse) {
      this.lightWreck();
    }
  }

  /** Дым и языки на обломках. Повтор только двигает очаги. */
  private lightWreck(): void {
    const spots = truckSpec.wreckFlames.map((spot) =>
      this.local(spot.x, spot.y),
    );
    this.fire.light(1, spots);
  }

  private wrecked(): boolean {
    return this.corpse !== null;
  }

  private placement(): Place {
    const fw = truckSpec.frameW;
    const fh = truckSpec.frameH;
    const scale = truckSpec.scale;
    const sole = this.wrecked() ? truckSpec.wreckInk : truckSpec.inkBottom;
    return {
      scale,
      fw,
      fh,
      left: Math.round(this.x - (fw * scale) / 2),
      top: Math.round(this.y - (sole + 1) * scale),
    };
  }

  /** Точка листа. При носе вправо x зеркалится. */
  private local(px: number, py: number): { x: number; y: number } {
    const place = this.placement();
    const srcX = this.heading > 0 ? place.fw - 1 - px : px;
    const s = place.scale;
    return {
      x: place.left + (srcX + 0.5) * s,
      y: place.top + (py + 0.5) * s,
    };
  }

  private bodyBox(): HitBox {
    const place = this.placement();
    const data = this.sheetData();
    const ink = data ? this.inkOf(data) : null;
    if (!ink) {
      return centerBox(
        this.x,
        this.y,
        place.fw * place.scale,
        place.fh * place.scale,
      );
    }
    const s = place.scale;
    return {
      left: place.left + ink.x0 * s,
      right: place.left + (ink.x1 + 1) * s,
      top: place.top + ink.y0 * s,
      bottom: place.top + (ink.y1 + 1) * s,
    };
  }

  private paint(
    gfx: Phaser.GameObjects.Graphics,
    covers: readonly Cover[],
  ): void {
    const sheet = this.sheetData();
    if (!sheet) {
      return;
    }
    const place = this.placement();
    const fw = place.fw;
    const fh = place.fh;
    const s = place.scale;
    for (let dy = 0; dy < fh; dy += 1) {
      const destY = place.top + Math.round(dy * s);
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
        const srcX = this.heading > 0 ? fw - 1 - dx : dx;
        const i = (dy * fw + srcX) * 4;
        if ((sheet.data[i + 3] ?? 0) < 16) {
          flush();
          continue;
        }
        const px = place.left + Math.round(dx * s);
        if (pointHidden(px + 0.5, destY + 0.5, this.y, covers)) {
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

  private paintFlash(
    gfx: Phaser.GameObjects.Graphics,
    covers: readonly Cover[],
  ): void {
    if (!this.flash || this.flashLeft <= 0) {
      return;
    }
    const spots = this.flash === 'guns' ? truckSpec.guns : truckSpec.tubes;
    for (const spot of spots) {
      const at = this.local(spot.x, spot.y);
      if (pointHidden(at.x, at.y, this.y, covers)) {
        continue;
      }
      if (this.flash === 'guns') {
        gfx.fillStyle(palette.muzzleRing, 1);
        gfx.fillCircle(at.x, at.y, 7);
        gfx.fillStyle(palette.star, 1);
        gfx.fillCircle(at.x, at.y, 4);
        gfx.fillStyle(palette.muzzle, 1);
        gfx.fillCircle(at.x, at.y, 2);
        continue;
      }
      gfx.fillStyle(0xff6a1a, 1);
      gfx.fillCircle(at.x, at.y, 4);
      gfx.fillStyle(0xffe8a0, 1);
      gfx.fillCircle(at.x, at.y, 2);
    }
  }

  private paintBar(): void {
    const view = this.view;
    if (!view || this.maxHp <= 0) {
      return;
    }
    const width = enemyBar.width;
    const height = enemyBar.height;
    const x = Math.round((view.width - width) / 2);
    const y = Math.round(view.sky.y + 6);
    const fill = Math.round((Math.max(0, this.hp) / this.maxHp) * width);
    this.bar.fillStyle(palette.barTrack, 1);
    this.bar.fillRect(x, y, width, height);
    if (fill > 0) {
      this.bar.fillStyle(palette.enemy, 1);
      this.bar.fillRect(x, y, fill, height);
    }
  }

  private opaque(x: number, y: number): boolean {
    const sheet = this.sheetData();
    if (!sheet) {
      return false;
    }
    const place = this.placement();
    const s = place.scale;
    const dx = Math.floor((x - place.left) / s);
    const dy = Math.floor((y - place.top) / s);
    if (dx < 0 || dy < 0 || dx >= place.fw || dy >= place.fh) {
      return false;
    }
    const srcX = this.heading > 0 ? place.fw - 1 - dx : dx;
    const i = (dy * place.fw + srcX) * 4;
    return (sheet.data[i + 3] ?? 0) >= 16;
  }

  private inkOf(sheet: ImageData): Ink | null {
    const key = this.wrecked() ? 'wreck' : `f${this.pose}`;
    const cached = this.inks.get(key);
    if (cached) {
      return cached;
    }
    const mark = frameInk(
      sheet.data,
      truckSpec.frameW,
      truckSpec.frameH,
      truckSpec.frameW,
      0,
    );
    if (!mark) {
      return null;
    }
    this.inks.set(key, mark);
    return mark;
  }

  private sheetData(): ImageData | null {
    return this.wrecked() ? this.wreckData() : this.hullData();
  }

  private hullData(): ImageData | null {
    const index = this.pose % truckSpec.frames;
    const cached = this.frames.get(index);
    if (cached) {
      return cached;
    }
    const data = this.readFrame(truckDrive.key, index);
    if (data) {
      this.frames.set(index, data);
    }
    return data;
  }

  private wreckData(): ImageData | null {
    if (this.wreckPixels) {
      return this.wreckPixels;
    }
    const data = this.readFrame(truckWreck.key, null);
    this.wreckPixels = data;
    return data;
  }

  private readFrame(key: string, index: number | null): ImageData | null {
    if (!this.scene.textures.exists(key)) {
      return null;
    }
    const texture = this.scene.textures.get(key);
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const cut = index === null ? texture.get() : texture.get(index);
    const source = cut.source.image as CanvasImageSource | null;
    if (!source) {
      return null;
    }
    const width = truckSpec.frameW;
    const height = truckSpec.frameH;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      source,
      cut.cutX,
      cut.cutY,
      cut.cutWidth,
      cut.cutHeight,
      0,
      0,
      width,
      height,
    );
    return ctx.getImageData(0, 0, width, height);
  }

  private bulletEnd(shot: Bullet): { x: number; y: number } {
    const view = this.view;
    return {
      x: shot.aimX,
      y: view ? soldierBodyY(view.track) : shot.fromY,
    };
  }

  private dropShots(): void {
    for (const shot of this.bullets) {
      shot.image.destroy();
    }
    this.bullets = [];
    for (const shot of this.arcs) {
      shot.smoke.stop();
      shot.smoke.destroy();
      shot.image.destroy();
    }
    this.arcs = [];
  }
}
