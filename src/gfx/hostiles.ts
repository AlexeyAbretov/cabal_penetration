import Phaser from 'phaser';
import type { FlightArrival, FlightBlock } from '../combat';
import type { Cover, ShotFace } from '../cover';
import type { Picture } from '../campaign/picture';
import {
  riderCount,
  scaleHurt,
  scaleWave,
  type Difficulty,
} from '../difficulty';
import { gameRuntime } from '../runtime';
import { isInfantry, isPack, isTank, waveQuota } from '../wave';
import type { DropKind } from '../constants';
import type { FrameLayout } from '../layout';
import { EnemyBag } from './drops';
import { Enemies } from './enemies';
import { Infantry } from './infantry';
import { Tanks } from './tanks';
import type { Debris } from './debris';
import type { Sparks } from './sparks';

export type HostileNote = {
  infantry: unknown;
  tanks: unknown;
  enemies: unknown;
  enemyBag: DropKind[][] | null;
};

export type HostileRecall = {
  infantry: unknown;
  tanks: unknown;
  enemies: unknown;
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

  abstract recall(kept: HostileRecall): void;

  abstract note(): HostileNote;

  /** Доля дропа за одно убийство. На полигоне пусто. */
  abstract takeKillDrops(): readonly DropKind[];
}

/** Волна картинки: пехота, техника, доли дропа с убийств. */
class WaveHostiles extends Hostiles {
  private readonly spoils: EnemyBag;
  private readonly enemies: Enemies;
  private readonly infantry: Infantry;
  private readonly tanks: Tanks;
  private readonly quotaTotal: number;

  constructor(
    scene: Phaser.Scene,
    picture: Picture,
    sparks: Sparks,
    debris: Debris,
    onKill: (points: number, rx: number, ry: number) => void,
    onGone: (count: number) => void,
    difficulty: Difficulty | null,
  ) {
    super();
    const enemies = difficulty?.enemies ?? 1;
    const hp = difficulty?.hp ?? 1;
    const wave = scaleWave(picture.wave, enemies);
    const riders = riderCount(enemies);
    this.quotaTotal = waveQuota(wave, riders);
    this.spoils = new EnemyBag(picture.enemyDrops, waveQuota(wave, riders));
    this.enemies = new Enemies(
      scene,
      wave.filter(isPack),
      sparks,
      onKill,
      onGone,
      hp,
      riders,
    );
    this.infantry = new Infantry(
      scene,
      wave.filter(isInfantry),
      sparks,
      onKill,
      hp,
    );
    this.tanks = new Tanks(scene, wave.filter(isTank), debris, onKill, hp);
  }

  quota(): number {
    return this.quotaTotal;
  }

  bind(view: FrameLayout): void {
    this.enemies.bind(view);
    this.infantry.bind(view);
    this.tanks.bind(view);
  }

  step(
    delta: number,
    view: FrameLayout,
    playerX: number,
    covers: readonly Cover[],
  ): void {
    this.enemies.step(delta, view, playerX);
    this.infantry.step(delta, view, playerX, covers);
    this.tanks.step(delta, view, playerX, covers);
  }

  arrive(
    delta: number,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    return [
      ...this.enemies.arrive(delta, view, blocks),
      ...this.infantry.arrive(delta, view, blocks),
      ...this.tanks.arrive(delta, view, blocks),
    ];
  }

  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    return [
      ...this.enemies.faces(amount),
      ...this.infantry.faces(amount, covers),
      ...this.tanks.faces(amount, covers),
    ];
  }

  blast(x: number, y: number, covers: readonly Cover[]): void {
    this.enemies.blast(x, y);
    this.infantry.blast(x, y, covers);
    this.tanks.blast(x, y, covers);
  }

  freeze(): void {
    this.enemies.freeze();
    this.infantry.freeze();
    this.tanks.freeze();
  }

  draw(covers: readonly Cover[]): void {
    this.enemies.draw();
    this.infantry.draw(covers);
    this.tanks.draw(covers);
  }

  drawBullets(
    gfx: Phaser.GameObjects.Graphics,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void {
    this.enemies.drawBullets(gfx, view, blocks);
    this.infantry.drawBullets(gfx, view, blocks);
    this.tanks.drawBullets(gfx, view, blocks);
  }

  recall(kept: HostileRecall): void {
    if (!this.spoils.recall(kept.enemyBag)) {
      this.spoils.skip(kept.slain);
    }
    this.infantry.recall(kept.infantry);
    this.tanks.recall(kept.tanks);
    this.enemies.recall(kept.enemies);
  }

  note(): HostileNote {
    return {
      enemyBag: this.spoils.note(),
      infantry: this.infantry.note(),
      tanks: this.tanks.note(),
      enemies: this.enemies.note(),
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

  recall(_kept: HostileRecall): void {}

  note(): HostileNote {
    return {
      enemyBag: null,
      infantry: null,
      tanks: null,
      enemies: null,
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
  onGone: (count: number) => void,
  difficulty: Difficulty | null,
): HostileMount {
  if (gameRuntime().withoutEnemies) {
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
      onGone,
      difficulty,
    ),
    strike,
  };
}
