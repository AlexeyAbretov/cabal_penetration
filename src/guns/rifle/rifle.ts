import Phaser from 'phaser';
import { autoBaseline } from '../baseline';
import { FireLoop } from '../fire-loop';
import { Weapon } from '../weapon';

/**
 * Автомат. Квадрат креста со стороной 16, удар 0.5.
 * Очередь бесконечная, петля без паузы.
 */
export class Rifle extends Weapon {
  readonly id = 'rifle' as const;
  /** Интервал очереди, пока левая кнопка зажата. */
  static readonly intervalMs = autoBaseline.intervalMs;
  /**
   * На сколько один выстрел удлиняет вспышку. Сама вспышка горит, пока
   * зажат спуск.
   */
  static readonly muzzleFlashMs = autoBaseline.muzzleFlashMs;
  static readonly damage = 0.5;
  /** Половина стороны креста. На кадре 512 сторона равна 16. */
  static readonly reach = autoBaseline.reach;
  static readonly reachY = autoBaseline.reachY;
  /** Разрыв посередине стороны креста, туда смотрит треугольник. */
  static readonly gap = autoBaseline.gap;
  static readonly mark = 0xff9a2e;
  static readonly holdMs = 0;
  /** Петля автомата. Повтор без паузы и без щелчка на стыке. */
  static readonly clipKey = 'gun-fire';
  static readonly clipUrl = 'sounds/gun-fire-loop.wav';
  /** Доля файла. 1 — как записано. */
  static readonly volume = 1;
  static readonly loopRate = 1;
  static readonly casingScale = 0.6;
  static readonly casingHeft = 1;
  static readonly casingKind = 'rifle' as const;

  protected readonly numbers = Rifle;
  private readonly loop: FireLoop;

  constructor(scene: Phaser.Scene) {
    super(scene);
    this.loop = new FireLoop(
      scene,
      Rifle.clipKey,
      Rifle.loopRate,
      Rifle.volume,
    );
  }

  protected hush(): void {
    this.loop.hush();
  }

  protected roar(): void {
    this.loop.roar();
  }
}
