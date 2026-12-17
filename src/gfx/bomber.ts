import Phaser from 'phaser';
import {
  centerBox,
  circleHitsRect,
  distanceToSegment,
  flightSample,
  rectsOverlap,
  type FlightArrival,
  type FlightBlock,
  type HitBox,
} from '../hit';
import { bombFall, frame, grenade, jetFly } from '../constants';
import { scaleHp } from '../difficulty';
import { readNum, readRecord } from '../fieldSnapshot';
import { pointHidden, shotFace, type Cover, type ShotFace } from '../cover';
import {
  fieldScale,
  fieldShare,
  fitScale,
  soldierBodyY,
  type FrameLayout,
} from '../layout';
import { bomberCap, bomberSpec } from '../bomberSpec';
import { effectLoudness } from '../soundVolume';
import { waitMs, type BomberGroup, type Wait } from '../wave';
import type { Debris } from './debris';
import { bomberBomb, bomberBombTex } from './bomberBomb';
import { deathBlast } from './deathBlast';
import { frameInk } from './frameInk';
import {
  ensureRocket,
  puffRocketSmoke,
  rocketSpriteScale,
  rocketTex,
  spawnRocketSmoke,
} from './rocket';
import { rocketGuide, stepRocket, type RocketBounds } from './rocketFlight';
import { playRocketShot } from './shotSound';
import { playBurst } from './burst';

type Phase = 'in' | 'rockets' | 'out';
type Volley = 'bombs' | 'rockets';

type Plane = {
  alive: boolean;
  hp: number;
  score: number;
  /** Доля ширины поля. На заходе это колонна солдата. */
  rx: number;
  /** Доля высоты неба. Выше кадра — отрицательная. */
  ry: number;
  phase: Phase;
  heading: -1 | 1;
  volley: Volley;
  /** Следующая точка крыла. Длина bays — очередь кончилась. */
  rocketBay: number;
  rocketWait: number;
  x: number;
  y: number;
};

type Bomb = {
  kind: 'bomb';
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  elapsed: number;
  travel: number;
  image: Phaser.GameObjects.Image;
};

type Rocket = {
  kind: 'rocket';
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

type Incoming = Bomb | Rocket;

type Pocket = {
  group: BomberGroup;
  sent: number;
  nextAt: number;
  primed: boolean;
};

type Ink = { x0: number; y0: number; x1: number; y1: number };

type Fell = (points: number, rx: number, ry: number, bar?: boolean) => void;

const deathDepth = 2.2;

/**
 * Бомбардировщик. Стартует сверху напротив солдата и идёт
 * на его X в момент вылета. У горизонта либо две бомбы, либо
 * две ракеты с промежутком. Уход за край идёт и во время пуска.
 * Бомбы падают отвесно от красных точек на крыльях.
 * Сбитый даёт очки и не ест полоску ENEMY.
 */
export class Bombers {
  private readonly pockets: Pocket[];
  private units: Plane[] = [];
  private incoming: Incoming[] = [];
  private clock = 0;
  private frozen = false;
  private playerX = 0;
  private view: FrameLayout | null = null;
  private raw: ImageData | null = null;
  private readonly turned = new Map<number, ImageData>();
  private readonly ink = new Map<number, Ink>();
  private readonly scene: Phaser.Scene;
  /** Свист текущего залпа. Нет бомб в воздухе — запись снята. */
  private fall: Phaser.Sound.BaseSound | null = null;
  /** Гул текущего захода. Самолёт ушёл или сбит — запись снята. */
  private jet: Phaser.Sound.BaseSound | null = null;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly debris: Debris;
  private readonly onKill: Fell;
  private readonly hpMul: number;

  constructor(
    scene: Phaser.Scene,
    groups: readonly BomberGroup[],
    debris: Debris,
    onKill: Fell,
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
    ensureRocket(scene);
    this.bodies = scene.add.graphics().setDepth(2.2);
  }

  freeze(): void {
    this.frozen = true;
    this.hushJet();
    this.dropBombs();
  }

  /** Все живые заходы падают. Полоску ENEMY это не ест. */
  slayAlive(): void {
    for (const plane of this.units) {
      if (!plane.alive) {
        continue;
      }
      this.wound(plane, plane.hp);
    }
    this.units = this.units.filter((plane) => plane.alive);
  }

  /** Кто ещё не вылетел. Очередь захода закрыта. */
  dropQueue(): void {
    for (const pocket of this.pockets) {
      pocket.sent = pocket.group.count;
      pocket.primed = true;
    }
  }

  note(): {
    clock: number;
    pockets: { sent: number; nextAt: number }[];
    units: {
      hp: number;
      rx: number;
      ry: number;
      phase: Phase;
      heading: -1 | 1;
      volley: Volley;
      rocketBay: number;
      rocketWait: number;
    }[];
  } {
    return {
      clock: this.clock,
      pockets: this.pockets.map((pocket) => ({
        sent: pocket.sent,
        nextAt: pocket.nextAt,
      })),
      units: this.units
        .filter((plane) => plane.alive)
        .map((plane) => ({
          hp: plane.hp,
          rx: plane.rx,
          ry: plane.ry,
          phase: plane.phase,
          heading: plane.heading,
          volley: plane.volley,
          rocketBay: plane.rocketBay,
          rocketWait: plane.rocketWait,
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
    const units: Plane[] = [];
    for (const item of row.units) {
      const saved = readRecord(item);
      if (!saved) {
        continue;
      }
      const hp = readNum(saved.hp);
      const rx = readNum(saved.rx);
      const ry = readNum(saved.ry);
      const heading = saved.heading === -1 ? -1 : 1;
      const phase: Phase =
        saved.phase === 'out'
          ? 'out'
          : saved.phase === 'rockets'
            ? 'rockets'
            : 'in';
      const volley: Volley = saved.volley === 'rockets' ? 'rockets' : 'bombs';
      const bayCount = bomberSpec.bays.length;
      const rocketBay = readNum(saved.rocketBay);
      const rocketWait = readNum(saved.rocketWait);
      if (hp === null || rx === null || ry === null || hp <= 0) {
        continue;
      }
      units.push({
        alive: true,
        hp,
        score: bomberSpec.score,
        rx,
        ry,
        phase,
        heading,
        volley,
        rocketBay:
          rocketBay !== null
            ? Math.min(bayCount, Math.max(0, Math.floor(rocketBay)))
            : bayCount,
        rocketWait: rocketWait !== null ? Math.max(0, rocketWait) : 0,
        x: 0,
        y: 0,
      });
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
    _covers: readonly Cover[],
  ): void {
    this.view = view;
    this.playerX = playerX;
    if (!this.frozen) {
      this.clock += delta;
      for (const plane of this.units) {
        this.advance(plane, delta, view);
      }
      this.units = this.units.filter((plane) => plane.alive);
      this.hushJetIfGone();
      this.spawn(view);
    }
    this.place(view);
  }

  arrive(delta: number, blocks: readonly FlightBlock[]): FlightArrival[] {
    if (this.frozen) {
      return [];
    }
    const landed: FlightArrival[] = [];
    const pending: Incoming[] = [];
    const bounds = this.rocketBounds();
    for (const shot of this.incoming) {
      if (shot.kind === 'bomb') {
        shot.elapsed += delta;
        const pose = flightSample(
          shot.fromX,
          shot.fromY,
          shot.toX,
          shot.toY,
          shot.elapsed,
          shot.travel,
          [],
        );
        shot.x = pose.x;
        shot.y = pose.y;
        if (!pose.arrived) {
          pending.push(shot);
          continue;
        }
        this.boom(pose.x, pose.y);
        shot.image.destroy();
        landed.push({
          x: pose.x,
          y: pose.y,
          section: null,
          arrived: true,
          splash: bomberSpec.blastRadius,
        });
        continue;
      }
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
    this.hushFallIfGone();
    return landed;
  }

  /**
   * Прямая на прицел или квадрат креста сбивает бомбу.
   * Сбитая до земли не рвётся.
   */
  intercept(
    fromX: number,
    fromY: number,
    aimX: number,
    aimY: number,
    box: HitBox,
  ): boolean {
    let hit: Bomb | null = null;
    let nearest = Infinity;
    for (const bomb of this.incoming) {
      if (bomb.kind !== 'bomb') {
        continue;
      }
      const along = this.along(bomb, fromX, fromY, aimX, aimY);
      if (along === null || along >= nearest) {
        continue;
      }
      nearest = along;
      hit = bomb;
    }
    if (!hit) {
      hit = this.inCross(box);
    }
    if (!hit) {
      return false;
    }
    this.pop(hit);
    return true;
  }

  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    const out: ShotFace[] = [];
    for (const plane of this.units) {
      if (!plane.alive) {
        continue;
      }
      const body = this.bodyBox(plane);
      out.push(
        shotFace(
          this.bodies,
          body,
          (x, y) =>
            this.opaque(plane, x, y) &&
            !pointHidden(x, y, this.airFoot(), covers),
          (x, y) => {
            this.wound(plane, amount, x, y);
            this.units = this.units.filter((unit) => unit.alive);
          },
          plane.y,
          2.2,
        ),
      );
    }
    return out;
  }

  blast(x: number, y: number, covers: readonly Cover[]): void {
    const radius = grenade.blastRadius;
    for (const plane of this.units) {
      if (!plane.alive) {
        continue;
      }
      const body = this.bodyBox(plane);
      if (!circleHitsRect(x, y, radius, body)) {
        continue;
      }
      const cx = (body.left + body.right) / 2;
      const cy = (body.top + body.bottom) / 2;
      if (pointHidden(cx, cy, this.airFoot(), covers)) {
        continue;
      }
      this.wound(plane, plane.hp);
    }
    this.units = this.units.filter((plane) => plane.alive);
  }

  draw(covers: readonly Cover[]): void {
    const gfx = this.bodies;
    gfx.clear();
    for (const plane of this.units) {
      if (!plane.alive) {
        continue;
      }
      const sheet = this.frame(this.turns(plane));
      if (sheet) {
        this.stamp(gfx, plane, sheet, covers);
      }
    }
  }

  drawBullets(): void {
    for (const shot of this.incoming) {
      if (shot.kind === 'bomb') {
        const scale = this.bombScale(shot.y);
        shot.image.setPosition(shot.x, shot.y);
        shot.image.setScale(scale);
        shot.image.setVisible(true);
        continue;
      }
      shot.image.setPosition(shot.x, shot.y);
      shot.image.setRotation(shot.angle);
      shot.image.setVisible(true);
      shot.smoke.setDepth(4.1);
    }
  }

  private bombScale(y: number): number {
    const view = this.view;
    const fit =
      view !== null ? fieldScale(y, view.field) * fitScale(view.field) : 1;
    return (bomberBomb.display / bomberBomb.frameHeight) * fit;
  }

  private countAlive(): number {
    return this.units.filter((plane) => plane.alive).length;
  }

  private spawn(view: FrameLayout): void {
    for (const pocket of this.pockets) {
      if (!pocket.primed) {
        pocket.nextAt = this.clock + waitMs(this.gap(pocket));
        pocket.primed = true;
      }
      if (pocket.sent >= pocket.group.count) {
        continue;
      }
      if (this.countAlive() >= bomberCap) {
        return;
      }
      if (this.clock < pocket.nextAt) {
        continue;
      }
      this.units.push(this.plane(view));
      this.playJet();
      pocket.sent += 1;
      pocket.nextAt = this.clock + waitMs(this.gap(pocket));
    }
  }

  private gap(pocket: Pocket): Wait {
    return pocket.group.gap ?? bomberSpec.gap;
  }

  private plane(view: FrameLayout): Plane {
    const field = view.field;
    const rx = (this.playerX - field.x) / Math.max(1, field.width);
    const heading: -1 | 1 = rx < 0.5 ? 1 : -1;
    return {
      alive: true,
      hp: scaleHp(bomberSpec.hp, this.hpMul),
      score: bomberSpec.score,
      rx,
      ry: -0.2,
      phase: 'in',
      heading,
      volley: Math.random() < 0.5 ? 'bombs' : 'rockets',
      rocketBay: bomberSpec.bays.length,
      rocketWait: 0,
      x: 0,
      y: 0,
    };
  }

  private advance(plane: Plane, delta: number, view: FrameLayout): void {
    if (plane.phase === 'in') {
      const step = bomberSpec.approach * (delta / 1000);
      const next = plane.ry + step;
      if (next < 1) {
        plane.ry = next;
        return;
      }
      plane.ry = 1;
      this.place(view);
      if (plane.volley === 'rockets') {
        this.fireRocketBay(plane, view, 0);
        plane.rocketBay = 1;
        plane.rocketWait =
          bomberSpec.bays.length > 1 ? bomberSpec.rocketGapMs : 0;
        const more = plane.rocketBay < bomberSpec.bays.length;
        plane.phase = more ? 'rockets' : 'out';
        return;
      }
      this.releaseBombs(plane, view);
      plane.phase = 'out';
      return;
    }
    if (plane.phase === 'rockets') {
      this.holdRockets(plane, delta, view);
    }
    this.leave(plane, delta, view);
  }

  private leave(plane: Plane, delta: number, view: FrameLayout): void {
    const step = bomberSpec.exit * (delta / 1000);
    plane.rx += plane.heading * step;
    const half =
      (bomberSpec.frameW * bomberSpec.scale) /
      2 /
      Math.max(1, view.field.width);
    const past =
      (plane.heading > 0 && plane.rx > 1 + half) ||
      (plane.heading < 0 && plane.rx < -half);
    if (past) {
      plane.alive = false;
    }
  }

  private holdRockets(plane: Plane, delta: number, view: FrameLayout): void {
    const bays = bomberSpec.bays.length;
    if (plane.rocketBay >= bays) {
      plane.phase = 'out';
      return;
    }
    plane.rocketWait -= delta;
    if (plane.rocketWait > 0) {
      return;
    }
    this.place(view);
    this.fireRocketBay(plane, view, plane.rocketBay);
    plane.rocketBay += 1;
    if (plane.rocketBay < bays) {
      plane.rocketWait = bomberSpec.rocketGapMs;
      return;
    }
    plane.phase = 'out';
  }

  private releaseBombs(plane: Plane, view: FrameLayout): void {
    const ground = soldierBodyY(view.track);
    for (const bay of bomberSpec.bays) {
      const from = this.bayAt(plane, bay.x, bay.y);
      const image = this.scene.add.image(from.x, from.y, bomberBombTex);
      image.setOrigin(0.5, 0.5);
      image.setDepth(4.62);
      image.setVisible(false);
      this.incoming.push({
        kind: 'bomb',
        x: from.x,
        y: from.y,
        fromX: from.x,
        fromY: from.y,
        toX: from.x,
        toY: ground,
        elapsed: 0,
        travel: bomberSpec.flightMs,
        image,
      });
    }
    this.playFall();
  }

  /** Одна запись на залп. Обе бомбы делят её. */
  private playFall(): void {
    this.hushFall();
    if (!this.scene.cache.audio.exists(bombFall.key)) {
      return;
    }
    const volume = effectLoudness(bombFall.key, bombFall.volume);
    const clip = this.scene.sound.add(bombFall.key, { volume });
    this.fall = clip;
    clip.once('complete', () => {
      this.endFall(clip);
    });
    if (!clip.play({ volume })) {
      this.endFall(clip);
    }
  }

  /** Свист молчит, когда бомб в воздухе не осталось. */
  private hushFallIfGone(): void {
    for (const shot of this.incoming) {
      if (shot.kind === 'bomb') {
        return;
      }
    }
    this.hushFall();
  }

  private hushFall(): void {
    const clip = this.fall;
    if (!clip) {
      return;
    }
    this.fall = null;
    if (clip.isPlaying || clip.isPaused) {
      clip.stop();
    }
    clip.destroy();
  }

  private endFall(clip: Phaser.Sound.BaseSound): void {
    if (this.fall !== clip) {
      return;
    }
    this.fall = null;
    clip.destroy();
  }

  /** Одна запись на заход. Следующий самолёт начинает свою. */
  private playJet(): void {
    this.hushJet();
    if (!this.scene.cache.audio.exists(jetFly.key)) {
      return;
    }
    const volume = effectLoudness(jetFly.key, jetFly.volume);
    const clip = this.scene.sound.add(jetFly.key, { volume });
    this.jet = clip;
    clip.once('complete', () => {
      this.endJet(clip);
    });
    if (!clip.play({ volume })) {
      this.endJet(clip);
    }
  }

  /** Гул молчит, когда живого самолёта больше нет. */
  private hushJetIfGone(): void {
    if (this.countAlive() > 0) {
      return;
    }
    this.hushJet();
  }

  private hushJet(): void {
    const clip = this.jet;
    if (!clip) {
      return;
    }
    this.jet = null;
    if (clip.isPlaying || clip.isPaused) {
      clip.stop();
    }
    clip.destroy();
  }

  private endJet(clip: Phaser.Sound.BaseSound): void {
    if (this.jet !== clip) {
      return;
    }
    this.jet = null;
    clip.destroy();
  }

  private fireRocketBay(plane: Plane, view: FrameLayout, index: number): void {
    const bay = bomberSpec.bays[index];
    if (!bay) {
      return;
    }
    const to = { x: this.playerX, y: soldierBodyY(view.track) };
    const span = view.width / frame.width;
    const speed = rocketGuide.speed * span;
    const from = this.bayAt(plane, bay.x, bay.y);
    const along = Math.atan2(to.y - from.y, to.x - from.x);
    const angle = along + bay.spread;
    const image = this.scene.add.image(from.x, from.y, rocketTex);
    image.setOrigin(0.5, 0.5);
    image.setScale(rocketSpriteScale);
    image.setRotation(angle);
    image.setDepth(4.15);
    image.setVisible(false);
    const smoke = spawnRocketSmoke(this.scene);
    smoke.setDepth(4.1);
    this.incoming.push({
      kind: 'rocket',
      x: from.x,
      y: from.y,
      angle,
      spread: bay.spread,
      aimX: to.x,
      aimY: to.y,
      speed,
      elapsed: 0,
      puffMs: 0,
      image,
      smoke,
    });
    playRocketShot(this.scene);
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

  private along(
    bomb: Bomb,
    fromX: number,
    fromY: number,
    aimX: number,
    aimY: number,
  ): number | null {
    const t = bomb.elapsed / Math.max(1, bomb.travel);
    if (t < bomberSpec.armT || t > bomberSpec.lateT) {
      return null;
    }
    const aimed =
      Math.hypot(aimX - bomb.x, aimY - bomb.y) <= bomberSpec.aimRadius;
    const span = distanceToSegment(bomb.x, bomb.y, fromX, fromY, aimX, aimY);
    if (!aimed && span.distance > bomberSpec.hitRadius) {
      return null;
    }
    return span.t;
  }

  private inCross(box: HitBox): Bomb | null {
    for (const bomb of this.incoming) {
      if (bomb.kind !== 'bomb') {
        continue;
      }
      const t = bomb.elapsed / Math.max(1, bomb.travel);
      if (t < bomberSpec.armT || t > bomberSpec.lateT) {
        continue;
      }
      const scale = this.bombScale(bomb.y);
      const body = centerBox(
        bomb.x,
        bomb.y,
        bomberBomb.frameWidth * scale,
        bomberBomb.frameHeight * scale,
      );
      if (rectsOverlap(box, body)) {
        return bomb;
      }
    }
    return null;
  }

  private pop(bomb: Bomb): void {
    this.debris.burst(bomb.x, bomb.y, 'spark', false, 'field');
    bomb.image.destroy();
    this.incoming = this.incoming.filter((other) => other !== bomb);
    this.hushFallIfGone();
  }

  private wound(
    plane: Plane,
    amount: number,
    atX?: number,
    atY?: number,
  ): void {
    if (!plane.alive || amount <= 0) {
      return;
    }
    const mark = this.bodyBox(plane);
    const x = atX ?? (mark.left + mark.right) / 2;
    const y = atY ?? (mark.top + mark.bottom) / 2;
    plane.hp -= amount;
    if (plane.hp > 0) {
      this.debris.burst(x, y, 'spark', false, 'field');
      return;
    }
    plane.alive = false;
    this.hushJetIfGone();
    const nose = this.bayAt(plane, bomberSpec.nose.x, bomberSpec.nose.y);
    const body = this.bayAt(plane, bomberSpec.body.x, bomberSpec.body.y);
    deathBlast(this.scene, nose, body, 0.75, deathDepth);
    this.fell(plane.score, x, y);
  }

  private fell(points: number, x: number, y: number): void {
    const field = this.view?.field;
    if (!field) {
      this.onKill(points, 0.5, 0.2, false);
      return;
    }
    const share = fieldShare(field, x, y);
    this.onKill(points, share.rx, 0.2, false);
  }

  private boom(x: number, y: number): void {
    playBurst(this.scene, x, y);
  }

  /**
   * Заход идёт по небу, поверх крана и корабля.
   * Подошва дальше любого декора поля, пиксели не режутся.
   */
  private airFoot(): number {
    return Number.POSITIVE_INFINITY;
  }

  private place(view: FrameLayout): void {
    const field = view.field;
    const sky = view.sky;
    for (const plane of this.units) {
      plane.x = Math.round(field.x + plane.rx * field.width);
      plane.y = Math.round(sky.y + plane.ry * sky.height);
    }
  }

  private turns(plane: Plane): number {
    if (plane.phase === 'in') {
      /** Лист нарисован носом вверх; при снижении не крутим на 180°. */
      return 0;
    }
    return plane.heading > 0 ? 1 : 3;
  }

  private bayAt(
    plane: Plane,
    px: number,
    py: number,
  ): { x: number; y: number } {
    const spun = spin(
      px,
      py,
      bomberSpec.frameW,
      bomberSpec.frameH,
      this.turns(plane),
    );
    const place = this.placement(plane);
    return {
      x: place.left + (spun.x + 0.5) * place.scale,
      y: place.top + (spun.y + 0.5) * place.scale,
    };
  }

  private placement(plane: Plane): {
    scale: number;
    left: number;
    top: number;
    fw: number;
    fh: number;
  } {
    const sheet = this.frame(this.turns(plane));
    const fw = sheet?.width ?? bomberSpec.frameW;
    const fh = sheet?.height ?? bomberSpec.frameH;
    const scale = bomberSpec.scale;
    return {
      scale,
      fw,
      fh,
      left: plane.x - (fw * scale) / 2,
      top: plane.y - (fh * scale) / 2,
    };
  }

  private bodyBox(plane: Plane): HitBox {
    const place = this.placement(plane);
    const turns = this.turns(plane);
    const sheet = this.frame(turns);
    const ink = sheet ? this.frameInk(sheet, turns) : null;
    if (!ink) {
      return centerBox(plane.x, plane.y, 96, 40);
    }
    const s = place.scale;
    return {
      left: place.left + ink.x0 * s,
      right: place.left + (ink.x1 + 1) * s,
      top: place.top + ink.y0 * s,
      bottom: place.top + (ink.y1 + 1) * s,
    };
  }

  private stamp(
    gfx: Phaser.GameObjects.Graphics,
    plane: Plane,
    sheet: ImageData,
    covers: readonly Cover[],
  ): void {
    const place = this.placement(plane);
    const fw = sheet.width;
    const fh = sheet.height;
    const s = place.scale;
    const left = place.left;
    const top = place.top;
    const foot = this.airFoot();
    for (let sy = 0; sy < fh; sy += 1) {
      const destY = Math.round(top + sy * s);
      let runX = 0;
      let runW = 0;
      let runColor = 0;
      const flush = (): void => {
        if (runW <= 0) {
          return;
        }
        gfx.fillStyle(runColor, 1);
        gfx.fillRect(
          runX,
          destY,
          Math.max(1, Math.round(runW)),
          Math.max(1, s),
        );
        runW = 0;
      };
      for (let sx = 0; sx < fw; sx += 1) {
        const i = (sy * fw + sx) * 4;
        if ((sheet.data[i + 3] ?? 0) < 16) {
          flush();
          continue;
        }
        const px = Math.round(left + sx * s);
        if (pointHidden(px + 0.5, destY + 0.5, foot, covers)) {
          flush();
          continue;
        }
        const color =
          ((sheet.data[i] ?? 0) << 16) |
          ((sheet.data[i + 1] ?? 0) << 8) |
          (sheet.data[i + 2] ?? 0);
        if (runW > 0 && color === runColor && px === runX + runW) {
          runW += s;
        } else {
          flush();
          runX = px;
          runW = s;
          runColor = color;
        }
      }
      flush();
    }
  }

  private opaque(plane: Plane, x: number, y: number): boolean {
    const turns = this.turns(plane);
    const sheet = this.frame(turns);
    if (!sheet) {
      return false;
    }
    const place = this.placement(plane);
    const sx = Math.floor((x - place.left) / place.scale);
    const sy = Math.floor((y - place.top) / place.scale);
    if (sx < 0 || sy < 0 || sx >= sheet.width || sy >= sheet.height) {
      return false;
    }
    const i = (sy * sheet.width + sx) * 4;
    return (sheet.data[i + 3] ?? 0) >= 16;
  }

  private frame(turns: number): ImageData | null {
    const cached = this.turned.get(turns);
    if (cached) {
      return cached;
    }
    const src = this.sheet();
    if (!src) {
      return null;
    }
    const data = spinSheet(src, turns);
    this.turned.set(turns, data);
    return data;
  }

  private sheet(): ImageData | null {
    if (this.raw) {
      return this.raw;
    }
    const key = bomberSpec.sheet.key;
    if (!this.scene.textures.exists(key)) {
      return null;
    }
    const frame = this.scene.textures.get(key).get();
    const source = frame.source.image as CanvasImageSource;
    const canvas = document.createElement('canvas');
    canvas.width = bomberSpec.frameW;
    canvas.height = bomberSpec.frameH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      source,
      frame.cutX,
      frame.cutY,
      frame.cutWidth,
      frame.cutHeight,
      0,
      0,
      bomberSpec.frameW,
      bomberSpec.frameH,
    );
    const data = ctx.getImageData(0, 0, bomberSpec.frameW, bomberSpec.frameH);
    this.strip(data);
    this.raw = data;
    return data;
  }

  private strip(data: ImageData): void {
    const mark = bomberSpec.bayMarker;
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

  private frameInk(sheet: ImageData, turns: number): Ink | null {
    const cached = this.ink.get(turns);
    if (cached) {
      return cached;
    }
    const ink = frameInk(sheet.data, sheet.width, sheet.height, sheet.width, 0);
    if (!ink) {
      return null;
    }
    this.ink.set(turns, ink);
    return ink;
  }

  private dropBombs(): void {
    this.hushFall();
    for (const shot of this.incoming) {
      if (shot.kind === 'rocket') {
        shot.smoke.stop();
        shot.smoke.destroy();
      }
      shot.image.destroy();
    }
    this.incoming.length = 0;
  }
}

/** Пиксель листа после поворотов на 90° по часовой. */
function spin(
  x: number,
  y: number,
  w: number,
  h: number,
  times: number,
): { x: number; y: number } {
  let cx = x;
  let cy = y;
  let cw = w;
  let ch = h;
  const steps = ((times % 4) + 4) % 4;
  for (let i = 0; i < steps; i += 1) {
    const nx = ch - 1 - cy;
    const ny = cx;
    cx = nx;
    cy = ny;
    const tmp = cw;
    cw = ch;
    ch = tmp;
  }
  return { x: cx, y: cy };
}

function spinSheet(src: ImageData, times: number): ImageData {
  const steps = ((times % 4) + 4) % 4;
  let cur = src;
  for (let n = 0; n < steps; n += 1) {
    const w = cur.width;
    const h = cur.height;
    const next = new ImageData(h, w);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const nx = h - 1 - y;
        const ny = x;
        const from = (y * w + x) * 4;
        const to = (ny * h + nx) * 4;
        next.data[to] = cur.data[from] ?? 0;
        next.data[to + 1] = cur.data[from + 1] ?? 0;
        next.data[to + 2] = cur.data[from + 2] ?? 0;
        next.data[to + 3] = cur.data[from + 3] ?? 0;
      }
    }
    cur = next;
  }
  return cur;
}
