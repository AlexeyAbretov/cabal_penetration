import { autoBaseline } from '../baseline';
import { Weapon } from '../weapon';

/**
 * Широкий ствол. Крест 56 на 28, реже, удар 3: зелёный снимается залпом.
 * Десять секунд, на границе картинки сгорает раньше срока.
 */
export class Spread extends Weapon {
  readonly id = 'spread' as const;
  /** Три паузы автомата. */
  static readonly intervalMs = autoBaseline.intervalMs * 3;
  /** Вспышка на залп; четверть паузы между выстрелами. */
  static readonly muzzleFlashMs = (autoBaseline.intervalMs * 3) / 4;
  static readonly damage = 3;
  static readonly reach = 28;
  static readonly reachY = 14;
  static readonly gap = 6;
  static readonly mark = 0xd24b3a;
  /** Срок. Новый подбор начинает его заново. */
  static readonly holdMs = 10_000;
  /** На каждый залп своя запись, без петли. */
  static readonly clipKey = 'shotgun-fire';
  static readonly clipUrl = 'sounds/shotgun-fire.mp3';
  static readonly casingScale = 1;
  static readonly casingHeft = 2;
  static readonly casingKind = 'shell' as const;

  protected readonly numbers = Spread;
  /**
   * Тот же язык, утолщён цельным блоком, без разъезжающихся рядов.
   * Между залпами его нет.
   */
  protected tongueAcross = 2;
  protected tongueOnShot = true;

  protected shotSound(): void {
    if (!this.scene.cache.audio.exists(Spread.clipKey)) return;
    this.scene.sound.play(Spread.clipKey);
  }
}
