import Phaser from 'phaser';
import { ejectCasing } from '../casing';
import { frame, grenade, gunboat, volley } from '../constants';
import { pointHidden, shotFace, type Cover, type ShotFace } from '../cover';
import { scaleHp } from '../difficulty';
import { readNum, readRecord } from '../fieldSnapshot';
import { frameInk, type FrameInk } from '../gfx/frameInk';
import { deathBlast } from '../gfx/deathBlast';
import type { Debris } from '../gfx/debris';
import { playBtrShot } from '../gfx/shotSound';
import type { WaterAt } from '../ground';
import {
  centerBox,
  circleHitsRect,
  flightSample,
  type FlightArrival,
  type FlightBlock,
  type HitBox,
} from '../hit';
import {
  belowHorizon,
  fieldScale,
  fieldShare,
  fitScale,
  soldierBodyY,
  type FrameLayout,
} from '../layout';
import { palette } from '../palette';
import {
  ensureVolleyFlightBullet,
  volleyFlightBullet,
} from '../volleyFlightBullet';
import { waitMs, type BoatGroup } from '../wave';
import {
  boatBreech,
  boatDeathBody,
  boatDeathNose,
  boatHull,
  boatMuzzle,
  boatSole,
  boatWreck,
} from './sheet';
import { BoatWake } from './wake';

const blastDepth = 3.35;

type FireMode = 'rest' | 'burst';

type Hull = {
  alive: boolean;
  hp: number;
  score: number;
  lane: number;
  rx: number;
  x: number;
  y: number;
  moored: boolean;
  anim: number;
  fire: FireMode;
  fireLeft: number;
  shots: number;
  muzzle: number;
  wakeWait: number;
  bowWait: number;
};

type Wreck = {
  lane: number;
  rx: number;
  x: number;
  y: number;
  age: number;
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
  group: BoatGroup;
  sent: number;
  nextAt: number;
  primed: boolean;
};

type Lay = {
  scale: number;
  halfW: number;
  sole: number;
};

/**
 * Катер с пулемётом. Слева из моря до кромки пляжа, дальше стоит.
 * Очередь из трёх пуль, как у БТР, только после остановки.
 * На нуле — обломок: часть корпуса уходит под воду и пропадает.
 */
export class Gunboats {
  private readonly pockets: Pocket[];
  private units: Hull[] = [];
  private wrecks: Wreck[] = [];
  private incoming: Shell[] = [];
  private clock = 0;
  private frozen = false;
  private playerX = 0;
  private view: FrameLayout | null = null;
  private spawnWaveDepth = 0;
  private readonly pixels = new Map<string, ImageData>();
  private ink: FrameInk | null = null;
  private inkReady = false;
  private readonly scene: Phaser.Scene;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly waves: Phaser.GameObjects.Graphics;
  private readonly wake = new BoatWake();
  private readonly debris: Debris;
  private readonly onKill: (points: number, rx: number, ry: number) => void;
  private readonly hpMul: number;
  private readonly water: WaterAt | null;

  constructor(
    scene: Phaser.Scene,
    groups: readonly BoatGroup[],
    debris: Debris,
    onKill: (points: number, rx: number, ry: number) => void,
    hpMul: number,
    water: WaterAt | null,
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
    this.water = water;
    this.bodies = scene.add.graphics().setDepth(3);
    this.waves = scene.add.graphics().setDepth(2.9);
  }

  freeze(): void {
    this.frozen = true;
    this.dropShells();
  }

  /** Все живые катера тонут, как от попадания. */
  slayAlive(): void {
    for (const hull of this.units) {
      if (!hull.alive) {
        continue;
      }
      this.wound(hull, hull.hp);
    }
    this.units = this.units.filter((hull) => hull.alive);
  }

  /** Снять остовы. Кнопка B не оставляет их на боссе. */
  clearWrecks(): void {
    this.wrecks = [];
  }

  /** Кто ещё не вышел. Очередь группы закрыта. */
  dropQueue(): number {
    let left = 0;
    for (const pocket of this.pockets) {
      left += Math.max(0, pocket.group.count - pocket.sent);
      pocket.sent = pocket.group.count;
      pocket.primed = true;
    }
    return left;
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
    if (this.frozen) {
      this.ageWrecks(delta);
      this.place(view);
      return;
    }
    this.clock += delta;
    this.wake.step(delta);
    for (const hull of this.units) {
      this.advance(hull, delta, view);
    }
    this.ageWrecks(delta);
    this.spawn(view);
    this.place(view);
    for (const hull of this.units) {
      if (!hull.alive) {
        continue;
      }
      this.wavesOf(hull, delta, view);
      this.shoot(hull, delta, view, covers);
    }
    this.units = this.units.filter((hull) => hull.alive);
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
      const to = { x: shot.aimX, y: soldierBodyY(view.track) };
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
      const depth =
        field === undefined
          ? undefined
          : 3.05 + fieldShare(field, hull.x, hull.y).ry * 0.95;
      out.push(
        shotFace(
          this.bodies,
          body,
          (x, y) =>
            this.opaque(hull, x, y) && !pointHidden(x, y, hull.y, covers),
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
    this.wake.paint(this.waves, (x, y) => pointHidden(x, y, y, covers));
    const gfx = this.bodies;
    gfx.clear();
    const marks = [
      ...this.units.map((hull) => ({
        y: hull.y,
        hull,
        wreck: null as Wreck | null,
      })),
      ...this.wrecks.map((wreck) => ({
        y: wreck.y,
        hull: null as Hull | null,
        wreck,
      })),
    ].sort((a, b) => a.y - b.y);
    for (const mark of marks) {
      if (mark.hull) {
        this.paintHull(gfx, mark.hull, covers);
      } else if (mark.wreck) {
        this.paintWreck(gfx, mark.wreck, covers);
      }
    }
    for (const hull of this.units) {
      if (hull.muzzle <= 0) {
        continue;
      }
      const at = this.spot(hull, this.bob(hull), boatMuzzle.x, boatMuzzle.y);
      if (!pointHidden(at.x, at.y, hull.y, covers)) {
        this.flash(gfx, hull, at);
      }
    }
  }

  drawBullets(
    _gfx: Phaser.GameObjects.Graphics,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void {
    for (const shot of this.incoming) {
      const to = { x: shot.aimX, y: soldierBodyY(view.track) };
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

  note(): {
    clock: number;
    pockets: { sent: number; nextAt: number }[];
    units: {
      hp: number;
      lane: number;
      rx: number;
      moored: boolean;
      anim: number;
      fire: FireMode;
      fireLeft: number;
      shots: number;
    }[];
    wrecks: { lane: number; rx: number; age: number }[];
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
          lane: hull.lane,
          rx: hull.rx,
          moored: hull.moored,
          anim: hull.anim,
          fire: hull.fire,
          fireLeft: hull.fireLeft,
          shots: hull.shots,
        })),
      wrecks: this.wrecks.map((wreck) => ({
        lane: wreck.lane,
        rx: wreck.rx,
        age: wreck.age,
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
    this.recallPockets(row.pockets);
    this.recallUnits(row.units);
    this.recallWrecks(row.wrecks);
  }

  private recallPockets(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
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

  private recallUnits(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    const units: Hull[] = [];
    for (const item of data) {
      const saved = readRecord(item);
      const hull = saved ? this.savedHull(saved) : null;
      if (hull) {
        units.push(hull);
      }
    }
    this.units = units;
  }

  private savedHull(saved: Record<string, unknown>): Hull | null {
    const hp = readNum(saved.hp);
    const lane = readNum(saved.lane);
    const rx = readNum(saved.rx);
    if (hp === null || lane === null || rx === null || hp <= 0) {
      return null;
    }
    const fireLeft = readNum(saved.fireLeft) ?? gunboat.openMs;
    const shots = readNum(saved.shots) ?? 0;
    const fire: FireMode = saved.fire === 'burst' ? 'burst' : 'rest';
    return {
      alive: true,
      hp,
      score: gunboat.score,
      lane,
      rx,
      x: 0,
      y: 0,
      moored: saved.moored === true,
      anim: readNum(saved.anim) ?? 0,
      fire: fire === 'burst' && shots <= 0 ? 'rest' : fire,
      fireLeft: Math.max(0, fireLeft),
      shots: Math.max(0, Math.min(gunboat.burst, Math.floor(shots))),
      muzzle: 0,
      wakeWait: 0,
      bowWait: 70,
    };
  }

  private recallWrecks(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    const wrecks: Wreck[] = [];
    for (const item of data) {
      const saved = readRecord(item);
      if (!saved) {
        continue;
      }
      const lane = readNum(saved.lane);
      const rx = readNum(saved.rx);
      const age = readNum(saved.age);
      if (lane === null || rx === null || age === null) {
        continue;
      }
      if (age >= gunboat.wreckMs) {
        continue;
      }
      wrecks.push({ lane, rx, x: 0, y: 0, age: Math.max(0, age) });
    }
    this.wrecks = wrecks;
  }

  private countAlive(): number {
    return this.units.filter((hull) => hull.alive).length;
  }

  private spawn(view: FrameLayout): void {
    if (!this.water) {
      return;
    }
    for (let index = 0; index < this.pockets.length; index += 1) {
      const pocket = this.pockets[index];
      if (!pocket) {
        continue;
      }
      if (this.spawnWaveDepth < (pocket.group.afterWaves ?? 0)) {
        continue;
      }
      if (pocket.group.hold && !this.earlierSent(index)) {
        continue;
      }
      if (!pocket.primed) {
        pocket.nextAt =
          this.clock + waitMs(pocket.group.hold ?? pocket.group.gap);
        pocket.primed = true;
      }
      if (pocket.sent >= pocket.group.count) {
        continue;
      }
      if (this.countAlive() >= gunboat.cap) {
        return;
      }
      if (this.clock < pocket.nextAt) {
        continue;
      }
      const hull = this.makeHull(view);
      if (!hull) {
        pocket.nextAt = this.clock + 500;
        continue;
      }
      this.units.push(hull);
      pocket.sent += 1;
      pocket.nextAt = this.clock + waitMs(pocket.group.gap);
    }
  }

  private earlierSent(index: number): boolean {
    const prev = this.pockets[index - 1];
    if (!prev) {
      return true;
    }
    return prev.sent >= prev.group.count;
  }

  private makeHull(view: FrameLayout): Hull | null {
    const taken = this.units
      .filter((hull) => hull.alive)
      .map((hull) => hull.lane);
    const lane = this.pickLane(view, taken);
    if (lane === null) {
      return null;
    }
    const y = view.field.y + belowHorizon(lane, view.field);
    const lay = this.layout(y, view);
    const field = view.field;
    const x = field.x - lay.halfW + 10;
    return {
      alive: true,
      hp: scaleHp(gunboat.hp, this.hpMul),
      score: gunboat.score,
      lane,
      rx: (x - field.x) / Math.max(1, field.width),
      x,
      y,
      moored: false,
      anim: 0,
      fire: 'rest',
      fireLeft: gunboat.openMs,
      shots: 0,
      muzzle: 0,
      wakeWait: 0,
      bowWait: 70,
    };
  }

  /**
   * Глубина, где слева есть море и до пляжа есть ход.
   * Близкие полосы не ставит: корпуса не встают друг на друга.
   */
  private pickLane(view: FrameLayout, taken: readonly number[]): number | null {
    const water = this.water;
    if (!water) {
      return null;
    }
    const field = view.field;
    const good: number[] = [];
    for (let i = 0; i < 9; i += 1) {
      const lane = 0.1 + (i / 8) * 0.16;
      if (taken.some((have) => Math.abs(have - lane) < 0.07)) {
        continue;
      }
      const y = field.y + belowHorizon(lane, field);
      const probe = field.x + field.width * 0.02;
      if (!water(probe, y, field, view.track)) {
        continue;
      }
      const shore = this.shoreX(y, view);
      const travel = (shore - field.x) / Math.max(1, field.width);
      if (travel < 0.14) {
        continue;
      }
      good.push(lane);
    }
    if (good.length === 0) {
      return null;
    }
    return good[Math.floor(Math.random() * good.length)] ?? null;
  }

  /** Последний пиксель открытой воды на этой глубине. */
  private shoreX(y: number, view: FrameLayout): number {
    const water = this.water;
    const field = view.field;
    if (!water || !water(field.x + 1, y, field, view.track)) {
      return field.x;
    }
    let lo = 0;
    let hi = Math.max(1, Math.floor(field.width));
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (water(field.x + mid, y, field, view.track)) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return field.x + lo;
  }

  private advance(hull: Hull, delta: number, view: FrameLayout): void {
    hull.anim += delta;
    hull.muzzle = Math.max(0, hull.muzzle - delta);
    if (hull.moored) {
      return;
    }
    const y = view.field.y + belowHorizon(hull.lane, view.field);
    const lay = this.layout(y, view);
    const field = view.field;
    const maxX = this.shoreX(y, view) - lay.halfW;
    const step = gunboat.speed * (delta / 1000);
    const next = hull.rx + step;
    const nextX = field.x + next * field.width;
    if (nextX >= maxX) {
      hull.rx = (maxX - field.x) / Math.max(1, field.width);
      hull.moored = true;
      hull.fire = 'rest';
      hull.shots = 0;
      hull.fireLeft = gunboat.openMs;
      return;
    }
    hull.rx = next;
  }

  private wavesOf(hull: Hull, delta: number, view: FrameLayout): void {
    const lay = this.layout(hull.y, view);
    const y = Math.round(hull.y);
    const scale = Math.max(0.45, lay.scale);
    const stern = Math.round(hull.x - lay.halfW * 0.72);
    const bow = Math.round(hull.x + lay.halfW * 0.78);
    const mid = Math.round(hull.x);
    if (hull.moored) {
      hull.wakeWait -= delta;
      if (hull.wakeWait > 0) {
        return;
      }
      hull.wakeWait = 200;
      const end = Math.floor(hull.anim / 200) % 2 === 0 ? stern : bow;
      this.wake.add(mid, y, scale, 'idle');
      this.wake.add(end, y, scale * 0.85, 'idle');
      return;
    }
    hull.wakeWait -= delta;
    if (hull.wakeWait <= 0) {
      hull.wakeWait = 80;
      this.wake.add(stern, y, scale, 'trail');
    }
    hull.bowWait -= delta;
    if (hull.bowWait <= 0) {
      hull.bowWait = 150;
      this.wake.add(bow, y, scale * 0.85, 'bow');
    }
  }

  private shoot(
    hull: Hull,
    delta: number,
    view: FrameLayout,
    covers: readonly Cover[],
  ): void {
    if (!hull.moored) {
      return;
    }
    if (hull.fire === 'rest') {
      hull.fireLeft -= delta;
      if (hull.fireLeft <= 0) {
        hull.fire = 'burst';
        hull.shots = gunboat.burst;
        hull.fireLeft = 0;
      }
      return;
    }
    hull.fireLeft -= delta;
    if (hull.fireLeft > 0) {
      return;
    }
    if (!this.launch(hull, view, covers)) {
      return;
    }
    hull.shots -= 1;
    if (hull.shots <= 0) {
      hull.fire = 'rest';
      hull.fireLeft = gunboat.restMs;
      return;
    }
    hull.fireLeft = gunboat.gapMs;
  }

  private launch(
    hull: Hull,
    view: FrameLayout,
    covers: readonly Cover[],
  ): boolean {
    const from = this.spot(hull, this.bob(hull), boatMuzzle.x, boatMuzzle.y);
    if (pointHidden(from.x, from.y, hull.y, covers)) {
      return false;
    }
    const to = { x: this.playerX, y: soldierBodyY(view.track) };
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const span = view.width / frame.width;
    const travelMs = Math.max(
      volley.minTravelMs,
      (dist / (volley.speed * span)) * 1000,
    );
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const image = this.scene.add.image(from.x, from.y, volley.bulletKey);
    image.setScale(
      volley.length / volleyFlightBullet.width,
      volley.thickness / volleyFlightBullet.height,
    );
    image.setDepth(4.2);
    image.setVisible(false);
    const tex = this.scene.textures.get(volley.bulletKey);
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.incoming.push({
      elapsed: 0,
      travelMs,
      fromX: from.x,
      fromY: from.y,
      aimX: to.x,
      image,
    });
    hull.muzzle = gunboat.flashMs;
    const breech = this.spot(hull, this.bob(hull), boatBreech.x, boatBreech.y);
    ejectCasing(this.scene, breech.x, breech.y, angle, 4.3, 0.75, 1, 'rifle');
    playBtrShot(this.scene);
    return true;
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
      this.debris.burst(x, y, 'spark', false, 'field');
      return;
    }
    hull.alive = false;
    const lay = this.view ? this.layout(hull.y, this.view) : null;
    const nose = this.spot(hull, 0, boatDeathNose.x, boatDeathNose.y);
    const body = this.spot(hull, 0, boatDeathBody.x, boatDeathBody.y);
    deathBlast(
      this.scene,
      nose,
      body,
      Math.max(0.65, (lay?.scale ?? 0.7) * 1.15),
      blastDepth,
    );
    this.wake.splash(hull.x, hull.y, Math.max(0.5, lay?.scale ?? 0.7));
    this.wrecks.push({
      lane: hull.lane,
      rx: hull.rx,
      x: hull.x,
      y: hull.y,
      age: 0,
    });
    this.fell(hull.score, x, y);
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

  private ageWrecks(delta: number): void {
    const next: Wreck[] = [];
    for (const wreck of this.wrecks) {
      wreck.age += delta;
      if (wreck.age < gunboat.wreckMs) {
        next.push(wreck);
      }
    }
    this.wrecks = next;
  }

  private place(view: FrameLayout): void {
    const field = view.field;
    for (const hull of this.units) {
      hull.y = field.y + belowHorizon(hull.lane, field);
      if (hull.moored) {
        const lay = this.layout(hull.y, view);
        const maxX = this.shoreX(hull.y, view) - lay.halfW;
        hull.rx = (maxX - field.x) / Math.max(1, field.width);
      }
      hull.x = field.x + hull.rx * field.width;
    }
    for (const wreck of this.wrecks) {
      wreck.y = field.y + belowHorizon(wreck.lane, field);
      wreck.x = field.x + wreck.rx * field.width;
    }
  }

  private layout(y: number, view: FrameLayout): Lay {
    const scale =
      gunboat.displayScale * fieldScale(y, view.field) * fitScale(view.field);
    return {
      scale,
      halfW: (boatHull.w * scale) / 2,
      sole: boatSole * scale,
    };
  }

  private bob(hull: Hull): number {
    const view = this.view;
    if (!view) {
      return 0;
    }
    const scale = this.layout(hull.y, view).scale;
    return Math.round(Math.sin(hull.anim / 180) * Math.max(1, scale));
  }

  private bodyBox(hull: Hull): HitBox {
    const view = this.view;
    if (!view) {
      return centerBox(hull.x, hull.y, 8, 8);
    }
    const lay = this.layout(hull.y, view);
    const origin = this.origin(hull.x, hull.y, this.bob(hull), lay);
    const ink = this.hullInk();
    if (!ink) {
      return centerBox(hull.x, hull.y - lay.sole / 2, lay.halfW * 2, lay.sole);
    }
    const s = lay.scale;
    return {
      left: origin.left + ink.x0 * s,
      right: origin.left + (ink.x1 + 1) * s,
      top: origin.top + ink.y0 * s,
      bottom: origin.top + (ink.y1 + 1) * s,
    };
  }

  private opaque(hull: Hull, x: number, y: number): boolean {
    const sheet = this.sheet('hull');
    const view = this.view;
    if (!sheet || !view) {
      return false;
    }
    const lay = this.layout(hull.y, view);
    const origin = this.origin(hull.x, hull.y, this.bob(hull), lay);
    const dx = Math.floor((x - origin.left) / lay.scale);
    const dy = Math.floor((y - origin.top) / lay.scale);
    if (dx < 0 || dy < 0 || dx >= boatHull.w || dy >= boatHull.h) {
      return false;
    }
    const i = (dy * boatHull.w + dx) * 4;
    return (sheet.data[i + 3] ?? 0) >= 16;
  }

  private spot(
    hull: Hull,
    yShift: number,
    px: number,
    py: number,
  ): { x: number; y: number } {
    const view = this.view;
    if (!view) {
      return { x: hull.x, y: hull.y };
    }
    const lay = this.layout(hull.y, view);
    const origin = this.origin(hull.x, hull.y, yShift, lay);
    return {
      x: origin.left + (px + 0.5) * lay.scale,
      y: origin.top + (py + 0.5) * lay.scale,
    };
  }

  private origin(
    x: number,
    y: number,
    yShift: number,
    lay: Lay,
  ): { left: number; top: number } {
    return {
      left: Math.round(x - lay.halfW),
      top: Math.round(y + yShift - lay.sole),
    };
  }

  private paintHull(
    gfx: Phaser.GameObjects.Graphics,
    hull: Hull,
    covers: readonly Cover[],
  ): void {
    this.paintSheet(
      gfx,
      'hull',
      hull.x,
      hull.y,
      this.bob(hull),
      false,
      1,
      hull.y,
      covers,
    );
  }

  private paintWreck(
    gfx: Phaser.GameObjects.Graphics,
    wreck: Wreck,
    covers: readonly Cover[],
  ): void {
    const view = this.view;
    if (!view) {
      return;
    }
    const lay = this.layout(wreck.y, view);
    const u = Math.min(1, wreck.age / gunboat.sinkMs);
    const ease = u * u * (3 - 2 * u);
    const sink = Math.round(boatHull.h * lay.scale * gunboat.sink * ease);
    const tail = 450;
    const fade =
      wreck.age < gunboat.wreckMs - tail
        ? 1
        : Math.max(0, (gunboat.wreckMs - wreck.age) / tail);
    this.paintSheet(
      gfx,
      'wreck',
      wreck.x,
      wreck.y,
      sink,
      true,
      fade,
      wreck.y,
      covers,
    );
  }

  private paintSheet(
    gfx: Phaser.GameObjects.Graphics,
    kind: 'hull' | 'wreck',
    x: number,
    y: number,
    yShift: number,
    clip: boolean,
    alpha: number,
    foot: number,
    covers: readonly Cover[],
  ): void {
    const sheet = this.sheet(kind);
    const view = this.view;
    if (!sheet || !view || alpha <= 0) {
      return;
    }
    const spec = kind === 'hull' ? boatHull : boatWreck;
    const lay = this.layout(y, view);
    const origin = this.origin(x, y, yShift, lay);
    const line = Math.round(y);
    const s = lay.scale;
    for (let dy = 0; dy < spec.h; dy += 1) {
      const destY = origin.top + Math.round(dy * s);
      if (clip && destY > line) {
        continue;
      }
      this.paintRow(
        gfx,
        sheet,
        spec.w,
        dy,
        origin.left,
        destY,
        s,
        alpha,
        foot,
        covers,
      );
    }
  }

  private paintRow(
    gfx: Phaser.GameObjects.Graphics,
    sheet: ImageData,
    fw: number,
    dy: number,
    left: number,
    destY: number,
    scale: number,
    alpha: number,
    foot: number,
    covers: readonly Cover[],
  ): void {
    let runX = 0;
    let runW = 0;
    let runColor = 0;
    const flush = (): void => {
      if (runW <= 0) {
        return;
      }
      gfx.fillStyle(runColor, alpha);
      gfx.fillRect(runX, destY, runW, 1);
      runW = 0;
    };
    for (let dx = 0; dx < fw; dx += 1) {
      const i = (dy * fw + dx) * 4;
      if ((sheet.data[i + 3] ?? 0) < 16) {
        flush();
        continue;
      }
      const px = left + Math.round(dx * scale);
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

  private flash(
    gfx: Phaser.GameObjects.Graphics,
    hull: Hull,
    at: { x: number; y: number },
  ): void {
    const view = this.view;
    const scale = view ? this.layout(hull.y, view).scale : 0.7;
    const outer = Math.max(2, Math.round(5 * scale));
    const mid = Math.max(1, Math.round(3 * scale));
    const core = Math.max(1, Math.round(2 * scale));
    gfx.fillStyle(palette.muzzleRing, 1);
    gfx.fillCircle(at.x, at.y, outer);
    gfx.fillStyle(palette.star, 1);
    gfx.fillCircle(at.x, at.y, mid);
    gfx.fillStyle(palette.muzzle, 1);
    gfx.fillCircle(at.x, at.y, core);
  }

  private hullInk(): FrameInk | null {
    if (this.inkReady) {
      return this.ink;
    }
    const sheet = this.sheet('hull');
    if (!sheet) {
      return null;
    }
    this.ink = frameInk(sheet.data, boatHull.w, boatHull.h, boatHull.w, 0);
    this.inkReady = true;
    return this.ink;
  }

  private sheet(kind: 'hull' | 'wreck'): ImageData | null {
    const cached = this.pixels.get(kind);
    if (cached) {
      return cached;
    }
    const spec = kind === 'hull' ? boatHull : boatWreck;
    if (!this.scene.textures.exists(spec.key)) {
      return null;
    }
    const source = this.scene.textures
      .get(spec.key)
      .getSourceImage() as CanvasImageSource;
    const canvas = document.createElement('canvas');
    canvas.width = spec.w;
    canvas.height = spec.h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, spec.w, spec.h);
    this.pixels.set(kind, data);
    return data;
  }

  private dropShells(): void {
    for (const shot of this.incoming) {
      shot.image.destroy();
    }
    this.incoming = [];
  }
}
