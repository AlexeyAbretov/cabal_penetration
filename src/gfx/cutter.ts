import Phaser from 'phaser';
import { lakeKeelShare } from '../campaign/levels/2_beach';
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
import { enemyBar, frame, grenade, heavyShell } from '../constants';
import { scaleHp } from '../difficulty';
import { readNum, readRecord } from '../fieldSnapshot';
import { pointHidden, shotFace, type Cover, type ShotFace } from '../cover';
import { fieldShare, soldierBodyY, type FrameLayout } from '../layout';
import { palette } from '../palette';
import { cutterHull, cutterWreck } from '../cutterSheet';
import { cutterSpec } from '../cutterSpec';
import { heavyShellImage } from '../heavyShell';
import type { Debris } from './debris';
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
import { playHeavyShot, playRocketShot } from './shotSound';
import { WaterWake } from './waterWake';

type Phase = 'off' | 'enter' | 'patrol';

/** Корпус ещё цел под разрывами, потом садится обломками. */
type Corpse = 'break' | 'sink' | 'rest';

/** Пушка, затем ракеты, затем стоянка до хода. */
type ShotKind = 'gun' | 'rockets' | 'hold';

type Flash = 'gun' | 'salvo';

type Ink = { x0: number; y0: number; x1: number; y1: number };

type Place = {
  scale: number;
  fw: number;
  fh: number;
  left: number;
  top: number;
};

type Shell = {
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

type CutterTune = {
  hp: number;
  score: number;
  gapMs: number;
  stillMs: number;
  periodMs: number;
  grenade: number;
};

/**
 * Босс пляжа на последней картинке.
 * Входит справа до середины и уже стреляет.
 * Дальше ходит вперёд и назад, нос остаётся слева.
 * Пушка бьёт в солдата, через паузу шахты пускают дуги
 * в случайные точки дорожки.
 * На нуле разрывы по корпусу, затем обломки и погружение
 * на часть корпуса. Обломки не пропадают.
 */
export class Cutter {
  private readonly scene: Phaser.Scene;
  private readonly boss: CutterTune;
  private readonly debris: Debris;
  private readonly onDown: (points: number, rx: number, ry: number) => void;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly wakeTrail = new WaterWake();
  private readonly maxHp: number;
  private hullPixels: ImageData | null = null;
  private wreckPixels: ImageData | null = null;
  private hullInk: Ink | null = null;

  private view: FrameLayout | null = null;
  private playerX = 0;
  private awake = false;
  private dead = false;
  private frozen = false;
  private hp = 0;
  private phase: Phase = 'off';
  private post = 0;
  private target: number = cutterSpec.mid;
  private rx = 0;
  private x = 0;
  private y = 0;
  private waterY = 0;
  private shot: ShotKind = 'gun';
  private shotLeft = 0;
  /** Первый выстрел пушки уже был: дальше корпус встаёт. */
  private opened = false;
  /** Стоит на месте, пока не кончится пауза после ракет. */
  private halted = false;
  private flash: Flash | null = null;
  private flashLeft = 0;
  private shells: Shell[] = [];
  private arcs: Arc[] = [];
  private corpse: Corpse | null = null;
  private sinkT = 0;
  private burstAt = 0;
  private burstLeft = 0;
  private hullSpots: { x: number; y: number }[] | null = null;
  private hullPops: { x: number; y: number }[] = [];
  private scored = false;

  constructor(
    scene: Phaser.Scene,
    boss: CutterTune,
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
    this.bodies = scene.add.graphics().setDepth(cutterSpec.depth);
    this.bar = scene.add.graphics().setDepth(cutterSpec.barDepth);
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
   * Дальняя техника не рисуется поверх корпуса.
   * Ближе нижнего края остов остаётся сверху.
   */
  shield(): Cover | null {
    if (!this.fighting() && this.corpse === null) {
      return null;
    }
    const box = this.bodyBox();
    return {
      box,
      sole: box.bottom,
      opaque: (x, y) => this.opaque(x, y),
    };
  }

  /** Гибель идёт, корпус ещё садится. */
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
    this.target = cutterSpec.mid;
    this.rx = view ? 1 + this.margin(view) : 1.2;
    this.shot = 'gun';
    this.shotLeft = 3000;
    this.opened = false;
    this.halted = false;
    this.flash = null;
    this.flashLeft = 0;
  }

  freeze(): void {
    this.frozen = true;
    this.dropShots();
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
    this.wakeTrail.step(delta);
    if (this.corpse) {
      this.stepCorpse(delta, view);
      return;
    }
    if (this.fighting() && !this.frozen) {
      const before = this.rx;
      this.cruise(delta);
      this.place(view);
      if (this.rx !== before) {
        this.trail(this.rx < before ? -1 : 1);
      }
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
    return [...this.stepShells(delta, blocks), ...this.stepArcs(delta, blocks)];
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
    this.wakeTrail.paint(gfx);
    const live = this.fighting() || this.corpse === 'break';
    const wreck = this.corpse === 'sink' || this.corpse === 'rest';
    if (live || wreck) {
      this.paint(gfx, covers);
    }
    if (this.fighting()) {
      this.paintFlash(gfx, covers);
      this.paintBar();
    }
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
        sinkT: this.sinkT,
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
      post: this.post,
      phase: this.phase,
      shot: this.shot,
      shotLeft: this.shotLeft,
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
    const shotLeft = readNum(row.shotLeft);
    this.awake = true;
    this.dead = false;
    this.hp = hp !== null && hp > 0 ? hp : this.maxHp;
    this.rx = rx ?? this.rx;
    this.post = post === 1 ? 1 : 0;
    this.phase = row.phase === 'patrol' ? 'patrol' : 'enter';
    this.target =
      this.phase === 'enter'
        ? cutterSpec.mid
        : (cutterSpec.posts[this.post] ?? cutterSpec.posts[0]);
    this.shot =
      row.shot === 'rockets' || row.shot === 'hold' ? row.shot : 'gun';
    this.shotLeft = shotLeft !== null ? Math.max(0, shotLeft) : 0;
    this.opened = row.opened === true;
    this.halted = row.halted === true;
  }

  private cruise(delta: number): void {
    if (this.halted) {
      return;
    }
    const step = cutterSpec.speed * (delta / 1000);
    const dir: -1 | 1 = this.target >= this.rx ? 1 : -1;
    if (Math.abs(this.target - this.rx) <= step) {
      this.rx = this.target;
      this.arrivePost();
      return;
    }
    this.rx += dir * step;
  }

  private arrivePost(): void {
    if (this.phase === 'enter') {
      this.phase = 'patrol';
      this.post = 0;
      this.target = cutterSpec.posts[0];
      return;
    }
    this.post = this.post === 0 ? 1 : 0;
    this.target = cutterSpec.posts[this.post] ?? cutterSpec.posts[0];
  }

  private arm(delta: number, view: FrameLayout): void {
    this.flashLeft -= delta;
    this.shotLeft -= delta;
    if (this.shotLeft > 0) {
      return;
    }
    if (this.shot === 'gun') {
      this.fireGun(view);
      if (this.opened) {
        this.halted = true;
      }
      this.opened = true;
      this.shot = 'rockets';
      this.shotLeft = this.boss.gapMs;
      return;
    }
    if (this.shot === 'rockets') {
      this.fireSalvo(view);
      this.halted = true;
      this.shot = 'hold';
      this.shotLeft = this.boss.stillMs;
      return;
    }
    this.halted = false;
    this.shot = 'gun';
    this.shotLeft = this.boss.periodMs;
  }

  private fireGun(view: FrameLayout): void {
    const from = this.local(cutterSpec.gun.x, cutterSpec.gun.y);
    this.launchShell(view, from.x, from.y);
    this.flash = 'gun';
    this.flashLeft = cutterSpec.flashMs;
  }

  private fireSalvo(view: FrameLayout): void {
    const tubes = cutterSpec.tubes;
    tubes.forEach((tube, index) => {
      const from = this.local(tube.x, tube.y);
      this.launchArc(view, from.x, from.y, index, tubes.length);
    });
    playRocketShot(this.scene);
    this.flash = 'salvo';
    this.flashLeft = cutterSpec.flashMs;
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
    image.setScale(cutterSpec.shellScale);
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

  private launchArc(
    view: FrameLayout,
    fromX: number,
    fromY: number,
    index: number,
    count: number,
  ): void {
    const field = view.field;
    const [x0, x1] = cutterSpec.arcSpan;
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
      cutterSpec.arcLift,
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
      travelMs: cutterSpec.arcMs,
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
    this.phase = 'off';
    this.flash = null;
    this.corpse = 'break';
    this.burstAt = 0;
    this.burstLeft = 0;
    this.sinkT = 0;
    this.dropShots();
  }

  private stepCorpse(delta: number, view: FrameLayout): void {
    if (this.corpse === 'break' || this.corpse === 'sink') {
      this.sinkT = Math.min(cutterSpec.sinkMs, this.sinkT + delta);
    } else {
      this.sinkT = cutterSpec.sinkMs;
    }
    this.place(view);
    if (this.corpse === 'break') {
      this.breakUp(delta);
      return;
    }
    if (this.corpse === 'sink') {
      this.finishSink();
      return;
    }
    this.settle();
  }

  /** Сразу обломки. Разрывы по руинам, корпус уже садится. */
  private breakUp(delta: number): void {
    this.burstLeft -= delta;
    if (this.burstLeft > 0) {
      return;
    }
    if (this.burstAt < cutterSpec.breakCount) {
      this.popHull();
      this.burstAt += 1;
      this.burstLeft = cutterSpec.breakGap;
      return;
    }
    this.corpse = 'sink';
    this.finishSink();
  }

  private finishSink(): void {
    if (this.sinkT < cutterSpec.sinkMs) {
      return;
    }
    this.sinkT = cutterSpec.sinkMs;
    this.corpse = 'rest';
    this.settle();
  }

  private popHull(): void {
    const spots = this.hullPoints().filter((spot) => {
      return this.local(spot.x, spot.y).y < this.waterY;
    });
    const first = this.pickHull(spots);
    const second = this.nearHull(spots, first);
    this.hullPops.push(first);
    deathBlast(
      this.scene,
      this.local(first.x, first.y),
      this.local(second.x, second.y),
      cutterSpec.deathScale,
      cutterSpec.depth + 0.2,
    );
  }

  private hullPoints(): readonly { x: number; y: number }[] {
    if (this.hullSpots) {
      return this.hullSpots;
    }
    const sheet = this.wreckData();
    if (!sheet) {
      return [];
    }
    const fw = cutterSpec.frameW;
    const fh = cutterSpec.frameH;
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
        if (!solid(x, y) || y >= cutterSpec.waterline) {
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
      x: cutterSpec.frameW / 2,
      y: cutterSpec.frameH / 2,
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
    const share = fieldShare(field, this.x, this.waterY);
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
    if (wreck !== 'break' && wreck !== 'sink' && wreck !== 'rest') {
      return;
    }
    const rx = readNum(row.rx);
    const sinkT = readNum(row.sinkT);
    const burstAt = readNum(row.burstAt);
    const burstLeft = readNum(row.burstLeft);
    this.corpse = wreck;
    this.rx = rx ?? this.rx;
    this.sinkT = sinkT !== null ? Math.max(0, sinkT) : 0;
    this.burstAt = burstAt !== null ? Math.max(0, Math.floor(burstAt)) : 0;
    this.burstLeft = burstLeft ?? 0;
    this.scored = row.scored === true;
  }

  private margin(view: FrameLayout): number {
    const half = (cutterSpec.frameW * cutterSpec.scale) / 2;
    return half / Math.max(1, view.field.width) + 0.02;
  }

  private place(view: FrameLayout): void {
    const field = view.field;
    this.x = Math.round(field.x + this.rx * field.width);
    const share = lakeKeelShare(field.width, field.height);
    this.waterY = Math.round(field.y + share * field.height);
    const drop = this.corpse
      ? (this.sinkT / cutterSpec.sinkMs) * cutterSpec.sinkPx * cutterSpec.scale
      : 0;
    const draft =
      (cutterSpec.inkBottom - cutterSpec.waterline) * cutterSpec.scale;
    const keelOff =
      (cutterSpec.inkBottom - cutterSpec.frameH / 2) * cutterSpec.scale;
    this.y = Math.round(this.waterY - keelOff + draft + drop);
  }

  /** След за тем концом, который сейчас сзади по ходу. */
  private trail(dir: -1 | 1): void {
    const box = this.bodyBox();
    const x = dir < 0 ? box.right : box.left;
    this.wakeTrail.touch(x, this.waterY, cutterSpec.scale);
  }

  private wrecked(): boolean {
    return this.corpse !== null;
  }

  private placement(): Place {
    const fw = cutterSpec.frameW;
    const fh = cutterSpec.frameH;
    const scale = cutterSpec.scale;
    return {
      scale,
      fw,
      fh,
      left: Math.round(this.x - (fw * scale) / 2),
      top: Math.round(this.y - (fh * scale) / 2),
    };
  }

  private local(px: number, py: number): { x: number; y: number } {
    const place = this.placement();
    const s = place.scale;
    return {
      x: place.left + (px + 0.5) * s,
      y: place.top + (py + 0.5) * s,
    };
  }

  private bodyBox(): HitBox {
    const place = this.placement();
    const data = this.wrecked() ? this.wreckData() : this.hullData();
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
    const water = Math.min(place.top + (ink.y1 + 1) * s, this.waterY);
    return {
      left: place.left + ink.x0 * s,
      right: place.left + (ink.x1 + 1) * s,
      top: place.top + ink.y0 * s,
      bottom: water,
    };
  }

  private paint(
    gfx: Phaser.GameObjects.Graphics,
    covers: readonly Cover[],
  ): void {
    const sheet = this.wrecked() ? this.wreckData() : this.hullData();
    if (!sheet) {
      return;
    }
    const place = this.placement();
    const fw = place.fw;
    const fh = place.fh;
    const s = place.scale;
    for (let dy = 0; dy < fh; dy += 1) {
      const destY = place.top + Math.round(dy * s);
      if (destY >= this.waterY) {
        continue;
      }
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
        const i = (dy * fw + dx) * 4;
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
    const spots = this.flash === 'gun' ? [cutterSpec.gun] : cutterSpec.tubes;
    for (const spot of spots) {
      const at = this.local(spot.x, spot.y);
      if (pointHidden(at.x, at.y, this.y, covers)) {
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
    const sheet = this.hullData();
    if (!sheet || y >= this.waterY) {
      return false;
    }
    const place = this.placement();
    const s = place.scale;
    const dx = Math.floor((x - place.left) / s);
    const dy = Math.floor((y - place.top) / s);
    if (dx < 0 || dy < 0 || dx >= place.fw || dy >= place.fh) {
      return false;
    }
    const i = (dy * place.fw + dx) * 4;
    return (sheet.data[i + 3] ?? 0) >= 16;
  }

  private inkOf(sheet: ImageData): Ink | null {
    if (sheet === this.hullPixels && this.hullInk) {
      return this.hullInk;
    }
    const mark = frameInk(
      sheet.data,
      cutterSpec.frameW,
      cutterSpec.frameH,
      cutterSpec.frameW,
      0,
    );
    if (!mark) {
      return null;
    }
    if (sheet === this.hullPixels) {
      this.hullInk = mark;
    }
    return mark;
  }

  private hullData(): ImageData | null {
    if (this.hullPixels) {
      return this.hullPixels;
    }
    const data = this.readSheet(
      cutterHull.key,
      cutterHull.frameWidth,
      cutterHull.frameHeight,
    );
    this.hullPixels = data;
    return data;
  }

  private wreckData(): ImageData | null {
    if (this.wreckPixels) {
      return this.wreckPixels;
    }
    const data = this.readSheet(
      cutterWreck.key,
      cutterWreck.frameWidth,
      cutterWreck.frameHeight,
    );
    this.wreckPixels = data;
    return data;
  }

  private readSheet(
    key: string,
    width: number,
    height: number,
  ): ImageData | null {
    if (!this.scene.textures.exists(key)) {
      return null;
    }
    const texture = this.scene.textures.get(key);
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const cut = texture.get();
    const source = cut.source.image as CanvasImageSource | null;
    if (!source) {
      return null;
    }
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
      cut.cutWidth,
      cut.cutHeight,
    );
    return ctx.getImageData(0, 0, width, height);
  }

  private shellEnd(shot: Shell): { x: number; y: number } {
    const view = this.view;
    return {
      x: shot.aimX,
      y: view ? soldierBodyY(view.track) : shot.fromY,
    };
  }

  private dropShots(): void {
    for (const shot of this.shells) {
      shot.image.destroy();
    }
    this.shells = [];
    for (const shot of this.arcs) {
      shot.smoke.stop();
      shot.smoke.destroy();
      shot.image.destroy();
    }
    this.arcs = [];
  }
}
