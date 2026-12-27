import Phaser from 'phaser';
import type { FlightArrival, FlightBlock, HitBox } from '../hit';
import type { Cover, ShotFace } from '../cover';
import type { LevelBoss } from '../campaign/level';
import type { Picture } from '../campaign/picture';
import { scaleHp, scaleHurt, type Difficulty } from '../difficulty';
import {
  isArmor,
  isBoat,
  isBomber,
  isDiver,
  isHelicopter,
  isInfantry,
  scaleWave,
  waveQuota,
} from '../wave';
import type { DropKind } from '../constants';
import type { FrameLayout } from '../layout';
import { gameRuntime } from '../runtime';
import { motion11 } from '../world/motion11';
import { armorSpecs } from '../armorSpec';
import { EnemyBag } from './drops';
import { Infantry } from '../infantry';
import { Divers } from '../diver';
import { Gunboats } from '../boat';
import { ArmorVehicle } from './armorVehicle';
import { Helicopters } from './helicopter';
import { Bombers } from './bomber';
import { Chinook } from './chinook';
import { Cutter } from './cutter';
import { Truck } from './truck';
import type { Debris } from './debris';
import type { Sparks } from './sparks';

export type HostileNote = {
  infantry: unknown;
  diver: unknown;
  armor: unknown;
  boat: unknown;
  helicopter: unknown;
  bomber: unknown;
  chinook: unknown;
  cutter: unknown;
  truck: unknown;
  enemyBag: DropKind[][] | null;
};

export type HostileRecall = {
  infantry: unknown;
  diver: unknown;
  armor: unknown;
  boat: unknown;
  helicopter: unknown;
  bomber: unknown;
  chinook: unknown;
  cutter: unknown;
  truck: unknown;
  enemyBag: DropKind[][] | null;
  slain: number;
  /** Победа уже идёт. Босса заново не будить. */
  settled: boolean;
};

export type HostileMount = {
  layer: Hostiles;
  /** Сколько жизней снимает одно вражеское попадание. Без волны — ноль. */
  strike: number;
};

/**
 * Всё, что спавнит волну, ест полоску ENEMY и стреляет в точку солдата.
 * Play зовёт один фасад; бой и полигон подставляют свою реализацию.
 */
export abstract class Hostiles {
  abstract quota(): number;

  abstract bind(view: FrameLayout): void;

  abstract step(
    delta: number,
    view: FrameLayout,
    playerX: number,
    covers: readonly Cover[],
  ): void;

  abstract arrive(
    delta: number,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): FlightArrival[];

  abstract faces(amount: number, covers: readonly Cover[]): ShotFace[];

  abstract blast(x: number, y: number, covers: readonly Cover[]): void;

  abstract freeze(): void;

  /** Победа: бой стоит, дым трупа босса ещё идёт. */
  abstract linger(delta: number): void;

  abstract draw(covers: readonly Cover[]): void;

  abstract drawBullets(
    gfx: Phaser.GameObjects.Graphics,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void;

  /** Сбить бомбу в полёте. Сбитая до земли не рвётся. */
  abstract intercept(
    fromX: number,
    fromY: number,
    aimX: number,
    aimY: number,
    box: HitBox,
  ): boolean;

  abstract recall(kept: HostileRecall): void;

  abstract note(): HostileNote;

  /** Доля дропа за одно убийство. На полигоне пусто. */
  abstract takeKillDrops(): readonly DropKind[];

  /** Полоска пуста, босс уровня ещё не выходил. */
  abstract pendingBoss(): boolean;

  /** Заморозить волну и вывести босса. */
  abstract wakeBoss(): void;

  /**
   * Полигон. Кто уже на поле — умирает. Остовы техники сходят.
   * Кто ещё не вышел, сходит с полоски без очков. Число — сколько
   * сегментов снять. null — босса нет или он уже вышел.
   */
  abstract skipToBoss(): number | null;

  /** Босс уже в небе. Лишнее убийство победу не начинает. */
  abstract fightingBoss(): boolean;

  /**
   * Полигон, N в бою с боссом. Живой начинает гибель.
   * true, пока она не доиграла: победу ставит её конец.
   */
  abstract slayBoss(): boolean;

  /**
   * Полигон, N. Кто на поле — гибнет. Кто ещё не вышел, не выходит.
   * Очки и полоску этот вызов не трогает.
   */
  abstract slayField(): void;
}

/** Волна картинки: пехота, техника, доли дропа с убийств. */
class WaveHostiles extends Hostiles {
  private readonly spoils: EnemyBag;
  private readonly infantry: Infantry;
  private readonly diver: Divers;
  private readonly armor: ArmorVehicle;
  private readonly boat: Gunboats;
  private readonly helicopter: Helicopters;
  private readonly bomber: Bombers;
  private readonly chinook: Chinook | null;
  private readonly cutter: Cutter | null;
  private readonly truck: Truck | null;
  private readonly onBossWake: () => void;
  private readonly quotaTotal: number;

  constructor(
    scene: Phaser.Scene,
    picture: Picture,
    sparks: Sparks,
    debris: Debris,
    onKill: (points: number, rx: number, ry: number) => void,
    difficulty: Difficulty | null,
    boss: LevelBoss | null,
    onBossDown: (points: number, rx: number, ry: number) => void,
    onBossWake: () => void,
  ) {
    super();
    this.onBossWake = onBossWake;
    const enemies = difficulty?.enemies ?? 1;
    const hp = difficulty?.hp ?? 1;
    const preset = gameRuntime().motion11 ? motion11 : null;
    const wave = preset ? [] : scaleWave(picture.wave, enemies);
    this.quotaTotal = preset ? preset.patrols.length + 1 : waveQuota(wave);
    this.spoils = new EnemyBag(
      preset ? [] : picture.enemyDrops,
      this.quotaTotal,
    );
    this.infantry = new Infantry(
      scene,
      wave.filter(isInfantry),
      sparks,
      onKill,
      hp,
      picture.ground?.water ?? null,
      preset?.patrols,
    );
    this.diver = new Divers(
      scene,
      wave.filter(isDiver),
      sparks,
      onKill,
      hp,
      picture.ground?.water ?? null,
      picture.ground?.waterScale ?? null,
    );
    this.armor = new ArmorVehicle(
      scene,
      wave.filter(isArmor),
      debris,
      onKill,
      hp,
    );
    if (preset) {
      // Танк служит ориентиром в движении. Он остаётся доступен для огня.
      this.armor.recall({
        units: [
          {
            kind: 'tank',
            hp: scaleHp(armorSpecs.tank.hp, hp),
            rx: preset.tank.x,
            lane: preset.tank.y,
            heading: 1,
          },
        ],
      });
      this.armor.freeze();
    }
    this.boat = new Gunboats(
      scene,
      wave.filter(isBoat),
      debris,
      onKill,
      hp,
      picture.ground?.water ?? null,
    );
    this.helicopter = new Helicopters(
      scene,
      wave.filter(isHelicopter),
      debris,
      onKill,
      hp,
    );
    this.bomber = new Bombers(scene, wave.filter(isBomber), debris, onKill, hp);
    this.chinook =
      boss?.kind === 'chinook'
        ? new Chinook(
            scene,
            {
              hp: boss.hp,
              score: boss.score,
              gapMs: boss.gapMs,
              grenade: boss.grenade,
            },
            debris,
            onBossDown,
            hp,
          )
        : null;
    this.cutter =
      boss?.kind === 'cutter'
        ? new Cutter(
            scene,
            {
              hp: boss.hp,
              score: boss.score,
              gapMs: boss.gapMs,
              stillMs: boss.stillMs,
              periodMs: boss.periodMs,
              grenade: boss.grenade,
            },
            debris,
            onBossDown,
            hp,
          )
        : null;
    this.truck =
      boss?.kind === 'truck'
        ? new Truck(
            scene,
            {
              hp: boss.hp,
              score: boss.score,
              gapMs: boss.gapMs,
              stillMs: boss.stillMs,
              periodMs: boss.periodMs,
              grenade: boss.grenade,
            },
            debris,
            onBossDown,
            hp,
          )
        : null;
  }

  quota(): number {
    return this.quotaTotal;
  }

  bind(view: FrameLayout): void {
    this.infantry.bind(view);
    this.diver.bind(view);
    this.armor.bind(view);
    this.boat.bind(view);
    this.helicopter.bind(view);
    this.bomber.bind(view);
    this.chinook?.bind(view);
    this.cutter?.bind(view);
    this.truck?.bind(view);
  }

  step(
    delta: number,
    view: FrameLayout,
    playerX: number,
    covers: readonly Cover[],
  ): void {
    this.infantry.step(delta, view, playerX, covers);
    this.diver.step(delta, view, playerX, covers);
    this.armor.setSpawnWaveDepth(this.infantry.spawnWaveDepth());
    this.boat.setSpawnWaveDepth(this.infantry.spawnWaveDepth());
    this.helicopter.setSpawnWaveDepth(this.infantry.spawnWaveDepth());
    this.armor.step(delta, view, playerX, covers);
    this.boat.step(delta, view, playerX, covers);
    this.helicopter.step(delta, view, playerX, covers);
    this.bomber.step(delta, view, playerX, covers);
    this.chinook?.step(delta, view, playerX, covers);
    this.cutter?.step(delta, view, playerX, covers);
    this.truck?.step(delta, view, playerX, covers);
  }

  arrive(
    delta: number,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    return [
      ...this.infantry.arrive(delta, view, blocks),
      ...this.diver.arrive(delta, view, blocks),
      ...this.armor.arrive(delta, view, blocks),
      ...this.boat.arrive(delta, view, blocks),
      ...this.helicopter.arrive(delta, view, blocks),
      ...this.bomber.arrive(delta, blocks),
      ...(this.chinook?.arrive(delta, view, blocks) ?? []),
      ...(this.cutter?.arrive(delta, view, blocks) ?? []),
      ...(this.truck?.arrive(delta, view, blocks) ?? []),
    ];
  }

  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    return [
      ...this.infantry.faces(amount, covers),
      ...this.diver.faces(amount, covers),
      ...this.armor.faces(amount, covers),
      ...this.boat.faces(amount, covers),
      ...this.helicopter.faces(amount, covers),
      ...this.bomber.faces(amount, covers),
      ...(this.chinook?.faces(amount, covers) ?? []),
      ...(this.cutter?.faces(amount, covers) ?? []),
      ...(this.truck?.faces(amount, covers) ?? []),
    ];
  }

  blast(x: number, y: number, covers: readonly Cover[]): void {
    this.infantry.blast(x, y, covers);
    this.diver.blast(x, y, covers);
    this.armor.blast(x, y, covers);
    this.boat.blast(x, y, covers);
    this.helicopter.blast(x, y, covers);
    this.bomber.blast(x, y, covers);
    this.chinook?.blast(x, y, covers);
    this.cutter?.blast(x, y, covers);
    this.truck?.blast(x, y, covers);
  }

  freeze(): void {
    this.holdWave();
    this.infantry.freeze();
    this.chinook?.freeze();
    this.cutter?.freeze();
    this.truck?.freeze();
  }

  linger(delta: number): void {
    this.chinook?.linger(delta);
    this.truck?.linger(delta);
  }

  /**
   * Корпус босса на земле. Пехота и дальняя техника
   * не рисуются поверх него.
   */
  private nearerBoss(): Cover[] {
    const out: Cover[] = [];
    const cutter = this.cutter?.shield() ?? null;
    const truck = this.truck?.shield() ?? null;
    if (cutter) {
      out.push(cutter);
    }
    if (truck) {
      out.push(truck);
    }
    return out;
  }

  /** Волна замирает на время босса. Сам босс ещё летит. */
  private holdWave(): void {
    this.infantry.hold();
    this.diver.freeze();
    this.armor.freeze();
    this.boat.freeze();
    this.helicopter.freeze();
    this.bomber.freeze();
  }

  draw(covers: readonly Cover[]): void {
    const nearer = this.nearerBoss();
    const field = nearer.length > 0 ? [...covers, ...nearer] : covers;
    this.infantry.draw(field);
    this.diver.draw(covers);
    this.armor.draw(covers, nearer);
    this.boat.draw(covers);
    this.helicopter.draw(covers);
    this.bomber.draw(covers);
    this.chinook?.draw(covers);
    this.cutter?.draw(covers);
    this.truck?.draw(covers);
  }

  drawBullets(
    gfx: Phaser.GameObjects.Graphics,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void {
    this.infantry.drawBullets(gfx, view, blocks);
    this.diver.drawBullets(gfx, view, blocks);
    this.armor.drawBullets(gfx, view, blocks);
    this.boat.drawBullets(gfx, view, blocks);
    this.helicopter.drawBullets(gfx, view, blocks);
    this.bomber.drawBullets();
    this.chinook?.drawBullets(gfx, view, blocks);
    this.cutter?.drawBullets(gfx, view, blocks);
    this.truck?.drawBullets(gfx, view, blocks);
  }

  recall(kept: HostileRecall): void {
    if (!this.spoils.recall(kept.enemyBag)) {
      this.spoils.skip(kept.slain);
    }
    this.infantry.recall(kept.infantry);
    this.diver.recall(kept.diver);
    this.armor.recall(kept.armor);
    this.boat.recall(kept.boat);
    this.helicopter.recall(kept.helicopter);
    this.bomber.recall(kept.bomber);
    this.chinook?.recall(kept.chinook);
    this.cutter?.recall(kept.cutter);
    this.truck?.recall(kept.truck);
    if (
      this.chinook?.fighting() ||
      this.chinook?.downed() ||
      this.cutter?.fighting() ||
      this.cutter?.downed() ||
      this.truck?.fighting() ||
      this.truck?.downed()
    ) {
      this.holdWave();
    }
    if (
      !kept.settled &&
      (this.chinook?.pending() ||
        this.cutter?.pending() ||
        this.truck?.pending()) &&
      this.quotaTotal > 0 &&
      kept.slain >= this.quotaTotal
    ) {
      this.wakeBoss();
    }
  }

  intercept(
    fromX: number,
    fromY: number,
    aimX: number,
    aimY: number,
    box: HitBox,
  ): boolean {
    return this.bomber.intercept(fromX, fromY, aimX, aimY, box);
  }

  note(): HostileNote {
    return {
      enemyBag: this.spoils.note(),
      infantry: this.infantry.note(),
      diver: this.diver.note(),
      armor: this.armor.note(),
      boat: this.boat.note(),
      helicopter: this.helicopter.note(),
      bomber: this.bomber.note(),
      chinook: this.chinook?.note() ?? null,
      cutter: this.cutter?.note() ?? null,
      truck: this.truck?.note() ?? null,
    };
  }

  pendingBoss(): boolean {
    return (
      (this.chinook?.pending() ||
        this.cutter?.pending() ||
        this.truck?.pending()) ??
      false
    );
  }

  wakeBoss(): void {
    const boss = this.chinook?.pending()
      ? this.chinook
      : this.cutter?.pending()
        ? this.cutter
        : this.truck?.pending()
          ? this.truck
          : null;
    if (!boss) {
      return;
    }
    this.holdWave();
    boss.wake();
    this.onBossWake();
  }

  fightingBoss(): boolean {
    return (
      (this.chinook?.fighting() ||
        this.cutter?.fighting() ||
        this.truck?.fighting()) ??
      false
    );
  }

  slayBoss(): boolean {
    const chinook = this.chinook;
    if (chinook && (chinook.fighting() || chinook.dying())) {
      chinook.slay();
      return true;
    }
    const cutter = this.cutter;
    if (cutter && (cutter.fighting() || cutter.dying())) {
      cutter.slay();
      return true;
    }
    const truck = this.truck;
    if (truck && (truck.fighting() || truck.dying())) {
      truck.slay();
      return true;
    }
    return false;
  }

  slayField(): void {
    this.infantry.slayAlive();
    this.diver.slayAlive();
    this.armor.slayAlive();
    this.boat.slayAlive();
    this.helicopter.slayAlive();
    this.bomber.slayAlive();
    this.bomber.dropQueue();
    this.infantry.dropQueue();
    this.diver.dropQueue();
    this.armor.dropQueue();
    this.boat.dropQueue();
    this.helicopter.dropQueue();
  }

  skipToBoss(): number | null {
    if (
      !this.chinook?.pending() &&
      !this.cutter?.pending() &&
      !this.truck?.pending()
    ) {
      return null;
    }
    this.holdWave();
    this.infantry.slayAlive();
    this.diver.slayAlive();
    this.armor.slayAlive();
    this.armor.clearWrecks();
    this.boat.slayAlive();
    this.boat.clearWrecks();
    this.helicopter.slayAlive();
    this.bomber.slayAlive();
    this.bomber.dropQueue();
    return (
      this.infantry.dropQueue() +
      this.diver.dropQueue() +
      this.armor.dropQueue() +
      this.boat.dropQueue() +
      this.helicopter.dropQueue()
    );
  }

  takeKillDrops(): readonly DropKind[] {
    return this.spoils.take();
  }
}

/** Полигон: стрельба по декору, полоска ENEMY скрыта, волны нет. */
class QuietHostiles extends Hostiles {
  quota(): number {
    return 0;
  }

  bind(_view: FrameLayout): void {}

  step(
    _delta: number,
    _view: FrameLayout,
    _playerX: number,
    _covers: readonly Cover[],
  ): void {}

  arrive(
    _delta: number,
    _view: FrameLayout,
    _blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    return [];
  }

  faces(_amount: number, _covers: readonly Cover[]): ShotFace[] {
    return [];
  }

  blast(_x: number, _y: number, _covers: readonly Cover[]): void {}

  freeze(): void {}

  linger(_delta: number): void {}

  draw(_covers: readonly Cover[]): void {}

  drawBullets(
    _gfx: Phaser.GameObjects.Graphics,
    _view: FrameLayout,
    _blocks: readonly FlightBlock[],
  ): void {}

  intercept(
    _fromX: number,
    _fromY: number,
    _aimX: number,
    _aimY: number,
    _box: HitBox,
  ): boolean {
    return false;
  }

  recall(_kept: HostileRecall): void {}

  note(): HostileNote {
    return {
      enemyBag: null,
      infantry: null,
      diver: null,
      armor: null,
      boat: null,
      helicopter: null,
      bomber: null,
      chinook: null,
      cutter: null,
      truck: null,
    };
  }

  pendingBoss(): boolean {
    return false;
  }

  wakeBoss(): void {}

  fightingBoss(): boolean {
    return false;
  }

  slayBoss(): boolean {
    return false;
  }

  slayField(): void {}

  skipToBoss(): number | null {
    return null;
  }

  takeKillDrops(): readonly DropKind[] {
    return [];
  }
}

export function openHostiles(
  scene: Phaser.Scene,
  picture: Picture,
  sparks: Sparks,
  debris: Debris,
  onKill: (points: number, rx: number, ry: number) => void,
  difficulty: Difficulty | null,
  boss: LevelBoss | null,
  onBossDown: (points: number, rx: number, ry: number) => void,
  quiet: boolean,
  onBossWake: () => void,
): HostileMount {
  if (quiet) {
    return { layer: new QuietHostiles(), strike: 0 };
  }
  const strike = difficulty ? scaleHurt(difficulty.damage) : 1;
  return {
    layer: new WaveHostiles(
      scene,
      picture,
      sparks,
      debris,
      onKill,
      difficulty,
      boss,
      onBossDown,
      onBossWake,
    ),
    strike,
  };
}
