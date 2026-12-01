import Phaser from 'phaser';
import { autoBaseline } from '../baseline';
import { FireLoop } from '../fire-loop';
import { Weapon } from '../weapon';

/**
 * Частый ствол. Тот же квадрат, что у автомата, удар 1, очередь чаще.
 * Десять секунд, повторный подбор начинает срок заново.
 */
export class Rapid extends Weapon {
  readonly id = 'rapid' as const;
  static readonly intervalMs = 70;
  static readonly muzzleFlashMs = autoBaseline.muzzleFlashMs;
  static readonly damage = 1;
  static readonly reach = autoBaseline.reach;
  static readonly reachY = autoBaseline.reachY;
  static readonly gap = autoBaseline.gap;
  static readonly mark = 0x3c7edb;
  /** Срок. Новый подбор начинает его заново. */
  static readonly holdMs = 10_000;
  /**
   * Петля: третий залп из
   * `freesound_community-smgshoot2-35768.mp3`.
   */
  static readonly clipKey = 'rapid-fire';
  static readonly clipUrl = 'sounds/rapid-fire.wav';
  /** Можно чуть поджать, если стык петли слышен. */
  static readonly loopRate = 1;
  /** У частого ствола гильза меньше и летит резче. */
  static readonly casingScale = 0.85;
  static readonly casingHeft = 0.72;
  static readonly casingKind = 'rifle' as const;

  protected readonly numbers = Rapid;
  private readonly loop: FireLoop;

  constructor(scene: Phaser.Scene) {
    super(scene);
    this.loop = new FireLoop(scene, Rapid.clipKey, Rapid.loopRate);
  }

  protected hush(): void {
    this.loop.hush();
  }

  protected roar(): void {
    this.loop.roar();
  }
}
