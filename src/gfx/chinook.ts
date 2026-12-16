import Phaser from 'phaser';
import {
  centerBox,
  circleHitsRect,
  flightSample,
  type FlightArrival,
  type FlightBlock,
  type HitBox,
} from '../hit';
import {
  chinookDead,
  enemyBar,
  frame,
  grenade,
  heavyShell,
} from '../constants';
import { effectLoudness } from '../soundVolume';
import { scaleHp } from '../difficulty';
import { readNum, readRecord } from '../fieldSnapshot';
import { pointHidden, shotFace, type Cover, type ShotFace } from '../cover';
import { fieldShare, soldierBodyY, type FrameLayout } from '../layout';
import { palette } from '../palette';
import { chinookWalk } from '../chinookSheet';
import { chinookSpec } from '../chinookSpec';
import { heavyShellImage } from '../heavyShell';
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
import {
  rocketGuide,
  stepRocket,
  type RocketBounds,
  type RocketState,
} from './rocketFlight';
import { holdRotor, releaseRotor } from './rotorSound';
import { playHeavyShot, playRocketShot } from './shotSound';

type Phase = 'off' | 'enter' | 'gap' | 'move';

/** Корпус ещё цел под разрывами, потом падает обломками и лежит. */
type Corpse = 'break' | 'fall' | 'ground';

type Ink = { x0: number; y0: number; x1: number; y1: number };

type Place = {
  scale: number;
  fw: number;
  fh: number;
  left: number;
  top: number;
  flip: boolean;
};

type Shell = {
  elapsed: number;
  travelMs: number;
  fromX: number;
  fromY: number;
  aimX: number;
  image: Phaser.GameObjects.Image;
};

/** Одна запись, когда обломки сели на землю. */
function playChinookDead(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(chinookDead.key)) {
    return;
  }
  scene.sound.play(chinookDead.key, {
    volume: effectLoudness(chinookDead.key, chinookDead.volume),
  });
}

type Rocket = RocketState & {
  image: Phaser.GameObjects.Image;
  smoke: Phaser.GameObjects.Particles.ParticleEmitter;
};

/**
 * Босс уровня на последней картинке.
 * Входит после пустой полоски, зависает и бьёт средней пушкой.
 * Через паузу уровня крайние бьют по одной, со своей паузой.
 * Затем перелёт и тот же заход.
 * Полоска сверху — его жизни, не ENEMY.
 * На нуле корпус остаётся: разрывы по фюзеляжу, обломки,
 * падение и огонь на земле. Обломки не пропадают.
 */
type ChinookTune = {
  hp: number;
  score: number;
  gapMs: number;
  grenade: number;
};

export class Chinook {
  private readonly scene: Phaser.Scene;
  private readonly boss: ChinookTune;
  private readonly debris: Debris;
  private readonly onDown: (points: number, rx: number, ry: number) => void;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly fire: SheetBurn;
  private readonly maxHp: number;
  private readonly pixels = new Map<number, ImageData>();
  private readonly ink = new Map<number, Ink>();
  private wreckPixels: ImageData | null = null;

  private view: FrameLayout | null = null;
  private playerX = 0;
  private awake = false;
  private dead = false;
  private frozen = false;
  private hp = 0;
  private phase: Phase = 'off';
  private post = 0;
  private target: number = chinookSpec.posts[0];
  private heading: -1 | 1 = 1;
  private rx = 0;
  private x = 0;
  private y = 0;
  private gapLeft = 0;
  private anim = 0;
  private flash: 'middle' | 'left' | 'right' | null = null;
  /** Следующая крайняя пушка. 0 — очередь не идёт. */
  private sideNext = 0;
  private sideWait = 0;
  private flashLeft = 0;
  private shells: Shell[] = [];
  private rockets: Rocket[] = [];
  private corpse: Corpse | null = null;
  private vy = 0;
  private burstAt = 0;
  private burstLeft = 0;
  private hullSpots: { x: number; y: number }[] | null = null;
  private hullPops: { x: number; y: number }[] = [];
  private scored = false;
  private savedRy: number | null = null;
  private rotorOn = false;

  constructor(
    scene: Phaser.Scene,
    boss: ChinookTune,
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
    this.bodies = scene.add.graphics().setDepth(chinookSpec.depth);
    this.bar = scene.add.graphics().setDepth(chinookSpec.barDepth);
    this.fire = new SheetBurn(scene, chinookSpec.depth + 0.08);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopRotors();
    });
  }

  /** Петля винтов, пока на кадре живой корпус. */
  private spinRotors(): void {
    if (this.rotorOn) {
      return;
    }
    if (!holdRotor(this.scene)) {
      return;
    }
    this.rotorOn = true;
  }

  /** Корпус стал обломками, либо кадр закрылся. */
  private stopRotors(): void {
    if (!this.rotorOn) {
      return;
    }
    this.rotorOn = false;
    releaseRotor();
  }

  /** Обломки уже лежат или ещё падают. Волна с этого боя не встаёт. */
  downed(): boolean {
    return this.corpse !== null;
  }

  /** Ещё не выходил и не сбит. */
  pending(): boolean {
    return !this.awake && !this.dead;
  }

  /** Уже в небе и ещё жив. */
  fighting(): boolean {
    return this.awake && !this.dead;
  }

  /** Гибель идёт, обломки ещё не на земле. */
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
    this.phase = 'enter';
    this.post = 0;
    this.target = chinookSpec.posts[0];
    this.heading = 1;
    this.rx = view ? -this.margin(view) : -0.4;
    this.gapLeft = 0;
    this.anim = 0;
    this.flash = null;
    this.flashLeft = 0;
    this.sideNext = 0;
    this.sideWait = 0;
    this.spinRotors();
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
    if (this.fighting()) {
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
      return;
    }
    if (this.fighting() && !this.frozen) {
      this.anim += delta;
      this.flashLeft -= delta;
      if (this.phase === 'enter' || this.phase === 'move') {
        this.cruise(delta, view);
      } else if (this.phase === 'gap') {
        this.hover(delta);
      }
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
    const landed: FlightArrival[] = [];
    landed.push(...this.stepShells(delta, blocks));
    landed.push(...this.stepRockets(delta, blocks));
    return landed;
  }

  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    if (!this.fighting()) {
      return [];
    }
    const body = this.bodyBox();
    const sky = this.view?.sky;
    const depth =
      sky === undefined
        ? undefined
        : 2.05 + ((this.y - sky.y) / Math.max(1, sky.height)) * 0.35;
    return [
      shotFace(
        this.bodies,
        body,
        (x, y) => this.opaque(x, y) && !pointHidden(x, y, this.y, covers),
        (x, y) => {
          this.wound(amount, x, y);
        },
        this.y,
        depth,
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
    const wreck = this.corpse === 'fall' || this.corpse === 'ground';
    if (live || wreck) {
      this.paint(gfx, covers);
    }
    if (this.fighting()) {
      this.paintFlash(gfx, covers);
      this.paintBar();
    }
    if (this.corpse && this.view) {
      const depth = this.seatDepth(this.view);
      this.bodies.setDepth(depth);
      this.fire.setDepth(depth + 0.08);
    }
    this.fire.draw();
  }

  drawBullets(
    _gfx: Phaser.GameObjects.Graphics,
    _view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void {
    for (const shot of this.shells) {
      const to = this.shellEnd(shot);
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
    for (const shot of this.rockets) {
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
      const height = this.view?.height ?? 1;
      return {
        awake: false,
        dead: true,
        wreck: this.corpse,
        rx: this.rx,
        ry: this.y / height,
        vy: this.vy,
        heading: this.heading,
        burstAt: this.burstAt,
        burstLeft: this.burstLeft,
        anim: this.anim,
        scored: this.scored,
      };
    }
    return {
      awake: true,
      dead: false,
      hp: this.hp,
      rx: this.rx,
      heading: this.heading,
      post: this.post,
      phase: this.phase,
      gapLeft: this.gapLeft,
      anim: this.anim,
      sideNext: this.sideNext,
      sideWait: this.sideWait,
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
      this.phase = 'off';
      this.restoreCorpse(row);
      return;
    }
    if (row.awake !== true) {
      return;
    }
    const hp = readNum(row.hp);
    const rx = readNum(row.rx);
    const post = readNum(row.post);
    const gapLeft = readNum(row.gapLeft);
    const anim = readNum(row.anim);
    this.awake = true;
    this.dead = false;
    this.hp = hp !== null && hp > 0 ? hp : this.maxHp;
    this.rx = rx ?? this.rx;
    this.heading = row.heading === -1 ? -1 : 1;
    this.post = post === 1 ? 1 : 0;
    this.target = chinookSpec.posts[this.post] ?? chinookSpec.posts[0];
    this.phase =
      row.phase === 'gap' || row.phase === 'move' ? row.phase : 'enter';
    this.gapLeft = gapLeft ?? this.boss.gapMs;
    this.anim = anim ?? 0;
    const sideNext = readNum(row.sideNext);
    const sideWait = readNum(row.sideWait);
    this.sideNext = sideNext === 1 ? 1 : 0;
    this.sideWait = sideWait !== null ? Math.max(0, sideWait) : 0;
    this.spinRotors();
  }

  private cruise(delta: number, view: FrameLayout): void {
    const step = chinookSpec.speed * (delta / 1000);
    const dir: -1 | 1 = this.target >= this.rx ? 1 : -1;
    this.heading = dir;
    if (Math.abs(this.target - this.rx) <= step) {
      this.rx = this.target;
      this.land(view);
      return;
    }
    this.rx += dir * step;
  }

  private land(view: FrameLayout): void {
    this.place(view);
    this.fireMiddle(view);
    this.phase = 'gap';
    this.gapLeft = this.boss.gapMs;
    this.flash = 'middle';
    this.flashLeft = chinookSpec.flashMs;
  }

  private hover(delta: number): void {
    if (this.sideNext > 0) {
      this.sideWait -= delta;
      if (this.sideWait > 0) {
        return;
      }
      const view = this.view;
      if (view) {
        this.fireSide(view, this.sideNext);
      }
      this.sideNext = 0;
      this.sideWait = 0;
      this.leavePost();
      return;
    }
    this.gapLeft -= delta;
    if (this.gapLeft > 0) {
      return;
    }
    const view = this.view;
    if (view) {
      this.fireSide(view, 0);
    }
    this.sideNext = 1;
    this.sideWait = chinookSpec.sideGapMs;
  }

  private leavePost(): void {
    this.post = this.post === 0 ? 1 : 0;
    this.target = chinookSpec.posts[this.post] ?? chinookSpec.posts[0];
    this.phase = 'move';
  }

  private fireMiddle(view: FrameLayout): void {
    const gun = chinookSpec.guns.middle;
    const from = this.local(gun.x, gun.y);
    this.launchShell(view, from.x, from.y);
  }

  private fireSide(view: FrameLayout, index: number): void {
    const guns = [chinookSpec.guns.left, chinookSpec.guns.right];
    const gun = guns[index];
    if (!gun) {
      return;
    }
    const from = this.local(gun.x, gun.y);
    this.launchRocket(view, from.x, from.y, gun.spread);
    this.flash = index === 0 ? 'left' : 'right';
    this.flashLeft = chinookSpec.flashMs;
  }

  private launchShell(view: FrameLayout, fromX: number, fromY: number): void {
    const to = { x: this.playerX, y: soldierBodyY(view.track) };
    const dist = Math.hypot(to.x - fromX, to.y - fromY);
    const span = view.width / frame.width;
    const travelMs = Math.max(
      heavyShell.minTravelMs,
      (dist / (heavyShell.speed * span)) * 1000,
    );
    const image = this.scene.add.image(fromX, fromY, heavyShellImage.key);
    image.setScale(chinookSpec.shellScale);
    image.setDepth(4.2);
    image.setVisible(false);
    if (this.scene.textures.exists(heavyShellImage.key)) {
      this.scene.textures
        .get(heavyShellImage.key)
        .setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    this.shells.push({
      elapsed: 0,
      travelMs,
      fromX,
      fromY,
      aimX: to.x,
      image,
    });
    playHeavyShot(this.scene);
  }

  private launchRocket(
    view: FrameLayout,
    fromX: number,
    fromY: number,
    spread: number,
  ): void {
    const to = { x: this.playerX, y: soldierBodyY(view.track) };
    const span = view.width / frame.width;
    const along = Math.atan2(to.y - fromY, to.x - fromX);
    const angle = along + spread;
    const image = this.scene.add.image(fromX, fromY, rocketTex);
    image.setOrigin(0.5, 0.5);
    image.setScale(rocketSpriteScale);
    image.setRotation(angle);
    image.setDepth(4.15);
    image.setVisible(false);
    const smoke = spawnRocketSmoke(this.scene);
    smoke.setDepth(4.1);
    this.rockets.push({
      x: fromX,
      y: fromY,
      angle,
      spread,
      aimX: to.x,
      aimY: to.y,
      speed: rocketGuide.speed * span,
      elapsed: 0,
      puffMs: 0,
      image,
      smoke,
    });
    playRocketShot(this.scene);
  }

  private stepShells(
    delta: number,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    const landed: FlightArrival[] = [];
    const pending: Shell[] = [];
    for (const shot of this.shells) {
      shot.elapsed += delta;
      const to = this.shellEnd(shot);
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
      playBurst(this.scene, pose.x, pose.y);
      shot.image.destroy();
      landed.push(pose);
    }
    this.shells = pending;
    return landed;
  }

  private stepRockets(
    delta: number,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    const landed: FlightArrival[] = [];
    const pending: Rocket[] = [];
    const bounds = this.rocketBounds();
    for (const shot of this.rockets) {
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
        continue;
      }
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
    this.rockets = pending;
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
    this.phase = 'off';
    this.flash = null;
    this.sideNext = 0;
    this.sideWait = 0;
    this.corpse = 'break';
    this.burstAt = 0;
    this.burstLeft = 0;
    this.vy = 0;
    this.dropShots();
  }

  private stepCorpse(delta: number, view: FrameLayout): void {
    this.fire.step(delta);
    if (this.savedRy !== null) {
      this.y = this.savedRy * view.height;
      this.savedRy = null;
    }
    this.x = Math.round(view.field.x + this.rx * view.field.width);
    if (this.corpse === 'break') {
      this.breakUp(delta, view);
      return;
    }
    if (this.corpse === 'fall') {
      this.drop(delta, view);
      return;
    }
    this.y = this.groundY(view);
    this.lightWreck();
    this.settle();
  }

  /** Живой корпус остаётся. Клуб — как у сбитого вертолёта. */
  private breakUp(delta: number, view: FrameLayout): void {
    this.anim += delta;
    this.place(view);
    this.burstLeft -= delta;
    if (this.burstLeft > 0) {
      return;
    }
    if (this.burstAt < chinookSpec.breakCount) {
      this.popHull();
      this.burstAt += 1;
      this.burstLeft = chinookSpec.breakGap;
      return;
    }
    this.corpse = 'fall';
    this.vy = 30;
    this.stopRotors();
  }

  /** Два близких клуба в случайной точке плотного корпуса. */
  private popHull(): void {
    const spots = this.hullPoints();
    const first = this.pickHull(spots);
    const second = this.nearHull(spots, first);
    this.hullPops.push(first);
    deathBlast(
      this.scene,
      this.local(first.x, first.y),
      this.local(second.x, second.y),
      chinookSpec.deathScale,
      chinookSpec.depth + 0.2,
    );
  }

  /**
   * Плотный корпус живого листа. Верх — диск винта, низ — стойки.
   * Редкая точка отсекается числом соседей.
   */
  private hullPoints(): readonly { x: number; y: number }[] {
    if (this.hullSpots) {
      return this.hullSpots;
    }
    const sheet = this.frameData(0);
    if (!sheet) {
      return [];
    }
    const fw = chinookSpec.frameW;
    const fh = chinookSpec.frameH;
    const solid = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= fw || y >= fh) {
        return false;
      }
      const i = (y * fw + x) * 4;
      return (sheet.data[i + 3] ?? 0) >= 16;
    };
    const spots: { x: number; y: number }[] = [];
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

  private pickHull(spots: readonly { x: number; y: number }[]): {
    x: number;
    y: number;
  } {
    const fallback = {
      x: chinookSpec.frameW / 2,
      y: chinookSpec.frameH / 2,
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

  private nearHull(
    spots: readonly { x: number; y: number }[],
    from: { x: number; y: number },
  ): { x: number; y: number } {
    const nearMin = 8;
    const nearMax = 22;
    const pool: { x: number; y: number }[] = [];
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

  private drop(delta: number, view: FrameLayout): void {
    const dt = delta / 1000;
    this.vy += chinookSpec.fallGravity * dt;
    this.y += this.vy * dt;
    const ground = this.groundY(view);
    if (this.y < ground) {
      return;
    }
    this.y = ground;
    this.vy = 0;
    this.corpse = 'ground';
    this.lightWreck();
    playChinookDead(this.scene);
    this.settle();
  }

  private lightWreck(): void {
    const spots = chinookSpec.wreckFlames.map((spot) =>
      this.local(spot.x, spot.y),
    );
    this.fire.light(1, spots);
  }

  /** Очки и победа — когда обломки уже на земле. */
  private settle(): void {
    if (this.scored) {
      return;
    }
    this.scored = true;
    this.fell(this.x, this.y);
  }

  private hoverY(view: FrameLayout): number {
    const sky = view.sky;
    const half = (chinookSpec.frameH * chinookSpec.scale) / 2;
    const laneY = sky.y + chinookSpec.lane * sky.height;
    const minY = sky.y + half;
    const maxY = sky.y + sky.height - half;
    return Math.round(Math.min(maxY, Math.max(minY, laneY)));
  }

  /** Центр обломков, когда низ чернил сел на ближний край поля. */
  private groundY(view: FrameLayout): number {
    const wreck = chinookSpec.wreck;
    const sole = wreck.inkBottom - wreck.frameHeight / 2;
    return view.track.y - sole;
  }

  private seatDepth(view: FrameLayout): number {
    const field = view.field;
    const ry = (this.y - field.y) / Math.max(1, field.height);
    const t = Math.min(1, Math.max(0, ry));
    return chinookSpec.depth + t * 1.4;
  }

  private restoreCorpse(row: Record<string, unknown>): void {
    const wreck = row.wreck;
    if (wreck !== 'break' && wreck !== 'fall' && wreck !== 'ground') {
      return;
    }
    const rx = readNum(row.rx);
    const ry = readNum(row.ry);
    const vy = readNum(row.vy);
    const burstAt = readNum(row.burstAt);
    const burstLeft = readNum(row.burstLeft);
    const anim = readNum(row.anim);
    this.corpse = wreck;
    this.rx = rx ?? this.rx;
    this.heading = row.heading === -1 ? -1 : 1;
    this.vy = vy ?? 0;
    this.burstAt = burstAt !== null ? Math.max(0, Math.floor(burstAt)) : 0;
    this.burstLeft = burstLeft ?? 0;
    this.anim = anim ?? 0;
    this.scored = row.scored === true;
    this.savedRy = ry;
    if (wreck === 'break') {
      this.spinRotors();
    }
  }

  private spark(atX: number, atY: number): void {
    const at = this.opaque(atX, atY)
      ? { x: atX, y: atY }
      : { x: this.x, y: this.y };
    this.debris.burst(at.x, at.y, 'spark', false, 'field');
  }

  private fell(x: number, y: number): void {
    const field = this.view?.field;
    if (!field) {
      this.onDown(this.boss.score, 0.5, 0.35);
      return;
    }
    const share = fieldShare(field, x, y);
    this.onDown(this.boss.score, share.rx, 0.35);
  }

  private margin(view: FrameLayout): number {
    const half = (chinookSpec.frameW * chinookSpec.scale) / 2;
    return half / Math.max(1, view.field.width) + 0.02;
  }

  private place(view: FrameLayout): void {
    const field = view.field;
    this.x = Math.round(field.x + this.rx * field.width);
    this.y = this.hoverY(view);
  }

  private wrecked(): boolean {
    return this.corpse === 'fall' || this.corpse === 'ground';
  }

  private placement(): Place {
    const wreck = this.wrecked();
    const fw = wreck ? chinookSpec.wreck.frameWidth : chinookSpec.frameW;
    const fh = wreck ? chinookSpec.wreck.frameHeight : chinookSpec.frameH;
    const scale = chinookSpec.scale;
    const flip = this.heading > 0;
    return {
      scale,
      fw,
      fh,
      left: Math.round(this.x - (fw * scale) / 2),
      top: Math.round(this.y - (fh * scale) / 2),
      flip,
    };
  }

  private local(px: number, py: number): { x: number; y: number } {
    const place = this.placement();
    const srcX = place.flip ? place.fw - 1 - px : px;
    const s = place.scale;
    return {
      x: place.left + (srcX + 0.5) * s,
      y: place.top + (py + 0.5) * s,
    };
  }

  private bodyBox(): HitBox {
    const place = this.placement();
    const data = this.frameData(this.pose());
    const ink = data ? this.frameInk(data, this.pose()) : null;
    if (!ink) {
      return centerBox(
        this.x,
        this.y,
        place.fw * place.scale,
        place.fh * place.scale,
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

  private pose(): number {
    const n = chinookSpec.frames;
    const step = Math.floor(this.anim / chinookSpec.animMs);
    return ((step % n) + n) % n;
  }

  private paint(
    gfx: Phaser.GameObjects.Graphics,
    covers: readonly Cover[],
  ): void {
    const sheet = this.wrecked()
      ? this.wreckData()
      : this.frameData(this.pose());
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
        const srcX = place.flip ? fw - 1 - dx : dx;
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
    const gun =
      this.flash === 'middle'
        ? chinookSpec.guns.middle
        : this.flash === 'left'
          ? chinookSpec.guns.left
          : chinookSpec.guns.right;
    const at = this.local(gun.x, gun.y);
    if (pointHidden(at.x, at.y, this.y, covers)) {
      return;
    }
    gfx.fillStyle(0xff6a1a, 1);
    gfx.fillCircle(at.x, at.y, 6);
    gfx.fillStyle(0xffe8a0, 1);
    gfx.fillCircle(at.x, at.y, 3);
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
    const sheet = this.frameData(this.pose());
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
    const srcX = place.flip ? place.fw - 1 - dx : dx;
    const i = (dy * place.fw + srcX) * 4;
    return (sheet.data[i + 3] ?? 0) >= 16;
  }

  private wreckData(): ImageData | null {
    if (this.wreckPixels) {
      return this.wreckPixels;
    }
    const wreck = chinookSpec.wreck;
    if (!this.scene.textures.exists(wreck.key)) {
      return null;
    }
    const texture = this.scene.textures.get(wreck.key);
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const cut = texture.get();
    const source = cut.source.image as CanvasImageSource | null;
    if (!source) {
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = wreck.frameWidth;
    canvas.height = wreck.frameHeight;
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
      cut.cutWidth,
      cut.cutHeight,
    );
    const data = ctx.getImageData(0, 0, wreck.frameWidth, wreck.frameHeight);
    this.wreckPixels = data;
    return data;
  }

  private frameData(index: number): ImageData | null {
    const cached = this.pixels.get(index);
    if (cached) {
      return cached;
    }
    const sheet = chinookWalk[index];
    if (!sheet || !this.scene.textures.exists(sheet.key)) {
      return null;
    }
    const texture = this.scene.textures.get(sheet.key);
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const frameCut = texture.get();
    const source = frameCut.source.image as CanvasImageSource | null;
    if (!source) {
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = chinookSpec.frameW;
    canvas.height = chinookSpec.frameH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      source,
      frameCut.cutX,
      frameCut.cutY,
      frameCut.cutWidth,
      frameCut.cutHeight,
      0,
      0,
      frameCut.cutWidth,
      frameCut.cutHeight,
    );
    const data = ctx.getImageData(0, 0, chinookSpec.frameW, chinookSpec.frameH);
    this.pixels.set(index, data);
    return data;
  }

  private frameInk(sheet: ImageData, index: number): Ink | null {
    const cached = this.ink.get(index);
    if (cached) {
      return cached;
    }
    const mark = frameInk(
      sheet.data,
      chinookSpec.frameW,
      chinookSpec.frameH,
      chinookSpec.frameW,
      0,
    );
    if (!mark) {
      return null;
    }
    this.ink.set(index, mark);
    return mark;
  }

  private shellEnd(shot: Shell): { x: number; y: number } {
    const view = this.view;
    return {
      x: shot.aimX,
      y: view ? soldierBodyY(view.track) : shot.fromY,
    };
  }

  private rocketBounds(): RocketBounds {
    const view = this.view;
    const pad = 16;
    if (!view) {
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
      maxX: view.width - pad,
      minY: view.sky.y + pad,
      maxY: view.track.y + view.track.height - pad,
      climbFloorY: view.sky.y + 40,
    };
  }

  private dropShots(): void {
    for (const shot of this.shells) {
      shot.image.destroy();
    }
    this.shells = [];
    for (const shot of this.rockets) {
      shot.smoke.stop();
      shot.smoke.destroy();
      shot.image.destroy();
    }
    this.rockets = [];
  }
}
