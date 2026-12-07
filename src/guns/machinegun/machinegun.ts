import Phaser from 'phaser';
import { autoBaseline } from '../baseline';
import { FireLoop } from '../fire-loop';
import { Weapon } from '../weapon';

/**
 * Пулемёт. Тот же квадрат, что у автомата, удар 1, очередь чаще.
 * Десять секунд, повторный подбор начинает срок заново.
 */
export class Machinegun extends Weapon {
  readonly id = 'machinegun' as const;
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
  static readonly clipKey = 'machinegun-fire';
  static readonly clipUrl = 'sounds/machinegun-fire.wav';
  /** Доля файла. 1 — как записано. */
  static readonly volume = 0.4;
  /**
   * На дорожке и в рамке. Кадр 40×24, третий в первом ряду листа.
   * Своими пикселями.
   */
  static readonly drop = {
    key: 'machinegun-drop',
    url: 'assets/pickup-machinegun.png',
    width: 40,
    height: 24,
  } as const;
  /** Можно чуть поджать, если стык петли слышен. */
  static readonly loopRate = 1;
  /** У пулемёта гильза меньше и летит резче. */
  static readonly casingScale = 0.6;
  static readonly casingHeft = 0.72;
  static readonly casingKind = 'rifle' as const;

  protected readonly numbers = Machinegun;
  private readonly loop: FireLoop;

  constructor(scene: Phaser.Scene) {
    super(scene);
    this.loop = new FireLoop(
      scene,
      Machinegun.clipKey,
      Machinegun.loopRate,
      Machinegun.volume,
    );
  }

  protected hush(): void {
    this.loop.hush();
  }

  protected roar(): void {
    this.loop.roar();
  }
}
