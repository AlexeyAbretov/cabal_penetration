import Phaser from 'phaser';
import type { FlightArrival, FlightBlock, HitBox } from '../combat';
import type { Cover, ShotFace } from '../cover';
import type { Picture } from '../campaign/picture';
import { scaleHurt, scaleWave, type Difficulty } from '../difficulty';
import { gameRuntime } from '../runtime';
import {
  isArmor,
  isBomber,
  isHelicopter,
  isInfantry,
  waveQuota,
} from '../wave';
import type { DropKind } from '../constants';
import type { FrameLayout } from '../layout';
import { EnemyBag } from './drops';
import { Infantry } from './infantry';
import { ArmorVehicle } from './armorVehicle';
import { Helicopters } from './helicopter';
import { Bombers } from './bomber';
import type { Debris } from './debris';
import type { Sparks } from './sparks';

export type HostileNote = {
  infantry: unknown;
  armor: unknown;
  helicopter: unknown;
  bomber: unknown;
  enemyBag: DropKind[][] | null;
};

export type HostileRecall = {
  infantry: unknown;
  armor: unknown;
  helicopter: unknown;
  bomber: unknown;
  enemyBag: DropKind[][] | null;
  slain: number;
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
}

/** Волна картинки: пехота, техника, доли дропа с убийств. */
class WaveHostiles extends Hostiles {
  private readonly spoils: EnemyBag;
  private readonly infantry: Infantry;
  private readonly armor: ArmorVehicle;
  private readonly helicopter: Helicopters;
  private readonly bomber: Bombers;
  private readonly quotaTotal: number;

  constructor(
    scene: Phaser.Scene,
    picture: Picture,
    sparks: Sparks,
    debris: Debris,
    onKill: (points: number, rx: number, ry: number) => void,
    difficulty: Difficulty | null,
  ) {
    super();
    const enemies = difficulty?.enemies ?? 1;
    const hp = difficulty?.hp ?? 1;
    const wave = scaleWave(picture.wave, enemies);
    this.quotaTotal = waveQuota(wave);
    this.spoils = new EnemyBag(picture.enemyDrops, waveQuota(wave));
    this.infantry = new Infantry(
      scene,
      wave.filter(isInfantry),
      sparks,
      onKill,
      hp,
    );
    this.armor = new ArmorVehicle(
      scene,
      wave.filter(isArmor),
      debris,
      onKill,
      hp,
    );
    this.helicopter = new Helicopters(
      scene,
      wave.filter(isHelicopter),
      debris,
      onKill,
      hp,
    );
    this.bomber = new Bombers(scene, wave.filter(isBomber), debris, onKill, hp);
  }

  quota(): number {
    return this.quotaTotal;
  }

  bind(view: FrameLayout): void {
    this.infantry.bind(view);
    this.armor.bind(view);
    this.helicopter.bind(view);
    this.bomber.bind(view);
  }

  step(
    delta: number,
    view: FrameLayout,
    playerX: number,
    covers: readonly Cover[],
  ): void {
    this.infantry.step(delta, view, playerX, covers);
    this.armor.setSpawnWaveDepth(this.infantry.spawnWaveDepth());
    this.helicopter.setSpawnWaveDepth(this.infantry.spawnWaveDepth());
    this.armor.step(delta, view, playerX, covers);
    this.helicopter.step(delta, view, playerX, covers);
    this.bomber.step(delta, view, playerX, covers);
  }

  arrive(
    delta: number,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    return [
      ...this.infantry.arrive(delta, view, blocks),
      ...this.armor.arrive(delta, view, blocks),
      ...this.helicopter.arrive(delta, view, blocks),
      ...this.bomber.arrive(delta, blocks),
    ];
  }

  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    return [
      ...this.infantry.faces(amount, covers),
      ...this.armor.faces(amount, covers),
      ...this.helicopter.faces(amount, covers),
      ...this.bomber.faces(amount, covers),
    ];
  }

  blast(x: number, y: number, covers: readonly Cover[]): void {
    this.infantry.blast(x, y, covers);
    this.armor.blast(x, y, covers);
    this.helicopter.blast(x, y, covers);
    this.bomber.blast(x, y, covers);
  }

  freeze(): void {
    this.infantry.freeze();
    this.armor.freeze();
    this.helicopter.freeze();
    this.bomber.freeze();
  }

  draw(covers: readonly Cover[]): void {
    this.infantry.draw(covers);
    this.armor.draw(covers);
    this.helicopter.draw(covers);
    this.bomber.draw(covers);
  }

  drawBullets(
    gfx: Phaser.GameObjects.Graphics,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void {
    this.infantry.drawBullets(gfx, view, blocks);
    this.armor.drawBullets(gfx, view, blocks);
    this.helicopter.drawBullets(gfx, view, blocks);
    this.bomber.drawBullets();
  }

  recall(kept: HostileRecall): void {
    if (!this.spoils.recall(kept.enemyBag)) {
      this.spoils.skip(kept.slain);
    }
    this.infantry.recall(kept.infantry);
    this.armor.recall(kept.armor);
    this.helicopter.recall(kept.helicopter);
    this.bomber.recall(kept.bomber);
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
      armor: this.armor.note(),
      helicopter: this.helicopter.note(),
      bomber: this.bomber.note(),
    };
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
      armor: null,
      helicopter: null,
      bomber: null,
    };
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
): HostileMount {
  if (gameRuntime().withoutEnemies) {
    return { layer: new QuietHostiles(), strike: 0 };
  }
  const strike = difficulty ? scaleHurt(difficulty.damage) : 1;
  return {
    layer: new WaveHostiles(scene, picture, sparks, debris, onKill, difficulty),
    strike,
  };
}
