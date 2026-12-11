import Phaser from 'phaser';
import type { Cover, ShotFace } from '../cover';
import { pointHidden, shotFace } from '../cover';
import { diver, grenade, infantry, volley } from '../constants';
import { diverClipCount } from '../diverSheet';
import type { WaterAt } from '../ground';
import { fieldShare, type FrameLayout, type Rect } from '../layout';
import { circleHitsRect, type FlightArrival, type FlightBlock } from '../hit';
import type { Sparks } from '../gfx/sparks';
import { WaterFountains } from '../gfx/waterFountain';
import type { DiverGroup } from '../wave';
import {
  arriveShots,
  clearShots,
  drawShots,
  launchRifle,
  sprayBlood,
  stepLimbs,
  type Limb,
  type Shot,
} from '../infantry';
import {
  cutRow,
  figureOpen,
  readFrame,
  visibleBox,
  visibleDots,
  type FrameCache,
} from './ink';
import { noteDivers, recallDivers } from './note';
import { drawDivers, type Stamp } from './paint';
import { stepPieces, tearBody, type Piece } from './sink';
import {
  beginRun,
  birthSwimmer,
  dropQueue as closeQueue,
  findSpan,
  openQueue,
  placeSwimmer,
  poseOf,
  queueDue,
  resumeRun,
  retrySpawn,
  takeSpawn,
  type DiverQueue,
  type Swimmer,
} from './wade';

type SplashAt = (x: number, y: number, field: Rect, track: Rect) => number;

/**
 * Водолазы картинки. Всплывают в открытой воде своей полосы,
 * бегают по ней влево и вправо и стреляют одной пулей.
 * Смерть от пули проигрывает ролик и стирает фигуру.
 * Попадание брызжет каплями, как у пехоты. Лужи не остаётся.
 * Граната рвёт видимое тело: куски падают в воду со всплеском.
 */
export class Divers {
  private readonly queue: DiverQueue;
  private units: Swimmer[] = [];
  private dying: Swimmer[] = [];
  private pieces: Piece[] = [];
  private drops: Limb[] = [];
  private incoming: Shot[] = [];
  private clock = 0;
  private frozen = false;
  private playerX = 0;
  private view: FrameLayout | null = null;
  private readonly cache: FrameCache;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly fountains = new WaterFountains();
  private readonly sparks: Sparks;
  private readonly onKill: (points: number, rx: number, ry: number) => void;
  private readonly hpMul: number;
  private readonly water: WaterAt | null;
  private readonly splashOf: SplashAt | null;

  constructor(
    scene: Phaser.Scene,
    groups: readonly DiverGroup[],
    sparks: Sparks,
    onKill: (points: number, rx: number, ry: number) => void,
    hpMul: number,
    water: WaterAt | null,
    splashOf: SplashAt | null,
  ) {
    this.queue = openQueue(groups);
    this.sparks = sparks;
    this.onKill = onKill;
    this.hpMul = hpMul;
    this.water = water;
    this.splashOf = splashOf;
    this.cache = { scene, pixels: new Map() };
    this.bodies = scene.add.graphics().setDepth(3);
  }

  freeze(): void {
    this.frozen = true;
    clearShots(this.incoming);
  }

  /** Все живые тонут, как от пули. */
  slayAlive(): void {
    for (const swimmer of this.units) {
      if (!swimmer.alive) {
        continue;
      }
      this.wound(swimmer, swimmer.hp);
    }
    this.units = this.units.filter((swimmer) => swimmer.alive);
  }

  /** Кто ещё не всплыл. */
  dropQueue(): number {
    return closeQueue(this.queue);
  }

  note(): unknown {
    return noteDivers(this.clock, this.queue, this.units);
  }

  recall(data: unknown): void {
    const next = recallDivers(data, this.queue);
    if (!next) {
      return;
    }
    this.clock = next.clock;
    this.units = next.units;
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(
    delta: number,
    view: FrameLayout,
    playerX: number,
    covers: readonly Cover[],
  ): void {
    this.view = view;
    this.playerX = playerX;
    if (!this.frozen) {
      this.clock += delta;
      for (const swimmer of this.units) {
        this.stepLive(swimmer, delta, covers);
      }
      this.units = this.units.filter((swimmer) => swimmer.alive);
      this.dying = this.dying.filter((swimmer) => this.stepDie(swimmer, delta));
      this.pieces = stepPieces(this.pieces, delta, (x, y) => {
        this.splash(x, y);
      });
      this.drops = stepLimbs(this.drops, delta);
      this.fountains.step(delta);
      this.spawn();
    }
    this.place();
  }

  arrive(
    delta: number,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    if (this.frozen) {
      return [];
    }
    const flown = arriveShots(this.incoming, delta, view, blocks);
    this.incoming = flown.pending;
    return flown.landed;
  }

  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    const out: ShotFace[] = [];
    for (const swimmer of this.units) {
      if (!swimmer.alive) {
        continue;
      }
      const box = this.boxOf(swimmer);
      if (!box) {
        continue;
      }
      out.push(
        shotFace(
          this.bodies,
          box,
          (x, y) => !pointHidden(x, y, swimmer.y, covers),
          (x, y) => {
            this.wound(swimmer, amount, undefined, x, y);
            this.units = this.units.filter((unit) => unit.alive);
          },
          swimmer.y,
        ),
      );
    }
    return out;
  }

  blast(x: number, y: number, covers: readonly Cover[]): void {
    for (const swimmer of this.units) {
      if (!swimmer.alive) {
        continue;
      }
      const box = this.boxOf(swimmer);
      if (!box || !circleHitsRect(x, y, grenade.blastRadius, box)) {
        continue;
      }
      const cx = (box.left + box.right) / 2;
      const cy = (box.top + box.bottom) / 2;
      if (pointHidden(cx, cy, swimmer.y, covers)) {
        continue;
      }
      this.wound(swimmer, swimmer.hp, { x, y });
    }
    this.units = this.units.filter((swimmer) => swimmer.alive);
  }

  draw(covers: readonly Cover[]): void {
    drawDivers(
      this.bodies,
      this.stamps(),
      this.pieces,
      this.drops,
      covers,
      this.cache,
    );
    this.fountains.draw(this.bodies);
  }

  drawBullets(
    _gfx: Phaser.GameObjects.Graphics,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void {
    drawShots(this.incoming, view, blocks);
  }

  private stepLive(
    swimmer: Swimmer,
    delta: number,
    covers: readonly Cover[],
  ): void {
    if (swimmer.phase === 'rise') {
      swimmer.anim += delta;
      if (swimmer.anim >= diver.riseMs) {
        beginRun(swimmer);
      }
      return;
    }
    if (swimmer.phase === 'run') {
      swimmer.anim += delta;
      swimmer.moveT = Math.min(1, swimmer.moveT + delta / swimmer.runMs);
      if (swimmer.moveT >= 1) {
        swimmer.phase = 'hold';
        swimmer.wait = diver.holdMs;
      }
      return;
    }
    if (swimmer.phase === 'burst') {
      this.stepBurst(swimmer, delta);
      return;
    }
    swimmer.wait -= delta;
    if (swimmer.wait > 0) {
      return;
    }
    if (swimmer.phase === 'hold') {
      if (!this.bodyOpen(swimmer, covers)) {
        resumeRun(swimmer);
        return;
      }
      swimmer.phase = 'aim';
      swimmer.wait = volley.leadMs;
      return;
    }
    if (swimmer.phase === 'aim') {
      if (!this.view || !this.bodyOpen(swimmer, covers)) {
        resumeRun(swimmer);
        return;
      }
      swimmer.phase = 'burst';
      swimmer.anim = 0;
      swimmer.fired = false;
      return;
    }
    resumeRun(swimmer);
  }

  private stepBurst(swimmer: Swimmer, delta: number): void {
    swimmer.anim += delta;
    const frame = Math.floor(swimmer.anim / diver.shootFrameMs);
    if (!swimmer.fired && frame >= diver.shootAt && this.view) {
      swimmer.fired = true;
      launchRifle(
        this.cache.scene,
        swimmer.x,
        swimmer.y - Math.round(8 * diver.fit),
        swimmer.y,
        2,
        this.view,
        this.playerX,
        this.incoming,
      );
    }
    if (frame >= diverClipCount.shoot) {
      swimmer.phase = 'recover';
      swimmer.wait = volley.recoverMs;
    }
  }

  private stepDie(swimmer: Swimmer, delta: number): boolean {
    swimmer.anim += delta;
    return swimmer.anim < diver.deadFrameMs * diverClipCount.dead;
  }

  private spawn(): void {
    const view = this.view;
    if (!view || !this.water || this.units.length >= diver.cap) {
      return;
    }
    if (!queueDue(this.queue, this.clock)) {
      return;
    }
    const group = this.queue.groups[this.queue.index];
    if (!group) {
      return;
    }
    const spanBand = Math.max(0, group.band.near - group.band.far);
    const lane = group.band.far + Math.random() * spanBand;
    const span = findSpan(view, lane, this.water);
    if (!span) {
      retrySpawn(this.queue, this.clock);
      return;
    }
    if (!takeSpawn(this.queue, this.clock)) {
      return;
    }
    this.units.push(birthSwimmer(lane, span, this.hpMul));
  }

  private wound(
    swimmer: Swimmer,
    amount: number,
    blast?: { x: number; y: number },
    atX?: number,
    atY?: number,
  ): void {
    if (!swimmer.alive || amount <= 0) {
      return;
    }
    swimmer.hp -= amount;
    if (swimmer.hp > 0) {
      this.bleed(swimmer, infantry.bloodHit.sprayGraze, true, atX, atY);
      return;
    }
    swimmer.alive = false;
    this.fell(swimmer);
    if (blast) {
      this.bleed(swimmer, infantry.bloodHit.sprayGraze, false);
      this.tear(swimmer, blast);
      return;
    }
    this.bleed(swimmer, infantry.bloodHit.sprayKill, true, atX, atY);
    swimmer.phase = 'die';
    swimmer.anim = 0;
    this.dying.push(swimmer);
  }

  /** Капли и крест, как у пехоты. Граната без креста. */
  private bleed(
    swimmer: Swimmer,
    count: number,
    flash: boolean,
    atX?: number,
    atY?: number,
  ): void {
    const box = this.boxOf(swimmer);
    let x = atX ?? (box ? (box.left + box.right) / 2 : swimmer.x);
    let y = atY ?? (box ? (box.top + box.bottom) / 2 : swimmer.y);
    if (box) {
      x = Math.min(box.right, Math.max(box.left, x));
      y = Math.min(box.bottom, Math.max(box.top, y));
    }
    if (flash) {
      this.sparks.add(x, y, infantry.bloodHit.sparkMs, 'blood');
    }
    sprayBlood(this.drops, x, y, swimmer.y, swimmer.y, count);
  }

  private tear(swimmer: Swimmer, blast: { x: number; y: number }): void {
    const pose = poseOf(swimmer);
    const image = readFrame(this.cache, pose.key);
    const dots = image
      ? visibleDots(
          image,
          cutRow(image, pose.shown),
          pose.flip,
          swimmer.x,
          swimmer.y,
        )
      : [];
    const parts = tearBody(dots, blast, swimmer.y, swimmer.y);
    this.pieces.push(...parts);
    if (parts.length === 0) {
      this.splash(swimmer.x, swimmer.y);
    }
  }

  private fell(swimmer: Swimmer): void {
    const field = this.view?.field;
    if (!field) {
      this.onKill(swimmer.score, 0.5, 0.5);
      return;
    }
    const share = fieldShare(field, swimmer.x, swimmer.y);
    this.onKill(swimmer.score, share.rx, share.ry);
  }

  private splash(x: number, y: number): void {
    const view = this.view;
    const scale =
      view && this.splashOf ? this.splashOf(x, y, view.field, view.track) : 1;
    this.fountains.add(x, y, Math.max(0.2, scale) * diver.splash);
  }

  private place(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    for (const swimmer of this.units) {
      placeSwimmer(swimmer, view);
    }
    for (const swimmer of this.dying) {
      placeSwimmer(swimmer, view);
    }
  }

  private stamps(): Stamp[] {
    return [...this.units, ...this.dying].map((swimmer) => {
      const pose = poseOf(swimmer);
      return {
        y: swimmer.y,
        x: swimmer.x,
        waterY: swimmer.y,
        key: pose.key,
        flip: pose.flip,
        shown: pose.shown,
      };
    });
  }

  private boxOf(swimmer: Swimmer): ReturnType<typeof visibleBox> {
    const pose = poseOf(swimmer);
    const image = readFrame(this.cache, pose.key);
    if (!image) {
      return null;
    }
    return visibleBox(
      image,
      cutRow(image, pose.shown),
      pose.flip,
      swimmer.x,
      swimmer.y,
    );
  }

  private bodyOpen(swimmer: Swimmer, covers: readonly Cover[]): boolean {
    const pose = poseOf(swimmer);
    const image = readFrame(this.cache, pose.key);
    if (!image) {
      return !pointHidden(
        swimmer.x,
        swimmer.y - Math.round(8 * diver.fit),
        swimmer.y,
        covers,
      );
    }
    return figureOpen(
      image,
      cutRow(image, pose.shown),
      pose.flip,
      swimmer.x,
      swimmer.y,
      covers,
    );
  }
}
