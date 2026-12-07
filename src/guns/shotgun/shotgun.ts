import { autoBaseline } from '../baseline';
import { effectLoudness } from '../../soundVolume';
import { Weapon } from '../weapon';

/**
 * Дробовик. Крест 56 на 28, реже, удар 3: зелёный снимается залпом.
 * Десять секунд, на границе картинки сгорает раньше срока.
 */
export class Shotgun extends Weapon {
  readonly id = 'shotgun' as const;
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
  /** Доля файла. 1 — как записано. */
  static readonly volume = 0.5;
  /**
   * На дорожке и в рамке. Кадр 40×24, третий в первом ряду листа.
   * Своими пикселями.
   */
  static readonly drop = {
    key: 'shotgun-drop',
    url: 'assets/pickup-shotgun.png',
    width: 40,
    height: 24,
  } as const;
  static readonly casingScale = 1;
  static readonly casingHeft = 2;
  static readonly casingKind = 'shell' as const;

  protected readonly numbers = Shotgun;
  /**
   * Тот же язык, утолщён цельным блоком, без разъезжающихся рядов.
   * Между залпами его нет.
   */
  protected tongueAcross = 2;
  protected tongueOnShot = true;

  protected shotSound(): void {
    if (!this.scene.cache.audio.exists(Shotgun.clipKey)) {
      return;
    }
    this.scene.sound.play(Shotgun.clipKey, {
      volume: effectLoudness(Shotgun.clipKey, Shotgun.volume),
    });
  }
}
