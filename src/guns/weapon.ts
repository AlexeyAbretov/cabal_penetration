import Phaser from 'phaser';
import { casingDepth, ejectCasing } from '../casing';
import { MuzzleFlash } from './flash';
import { type GunFace, type ShotFrame, type WeaponId } from './types';

/**
 * Очередь в руках. Кувырок её обрывает. Ствол сам решает звук и язык.
 * Числа ствола — статические свойства его класса.
 */
export abstract class Weapon {
  abstract readonly id: WeaponId;
  /** Очередь не переживает кувырок: кнопку надо отпустить и нажать снова. */
  private blockFire = false;
  private fireCooldown = 0;
  private muzzleLife = 0;
  private holdLeft = 0;
  protected abstract readonly numbers: GunFace;
  protected tongueAlong = 1;
  protected tongueAcross = 1;
  /** Широкий оставляет язык только на залп. */
  protected tongueOnShot = false;
  private readonly muzzle: MuzzleFlash;

  constructor(protected readonly scene: Phaser.Scene) {
    this.muzzle = new MuzzleFlash(scene);
  }

  hold(): number {
    return Math.max(0, this.holdLeft);
  }

  /** Зажатая после кувырка кнопка не должна открыть новый ствол. */
  carry(blocked: boolean): void {
    this.blockFire = blocked;
  }

  /**
   * Сброс очереди в кадр, когда кувырок только начался. Язык гаснет на шаге
   * очереди.
   */
  interrupt(triggerHeld: boolean): void {
    this.fireCooldown = 0;
    if (triggerHeld) {
      this.blockFire = true;
    }
  }

  /**
   * Зажатая после кувырка кнопка очередь не продолжает. Вспышка листа ждёт
   * нового нажатия.
   */
  acceptsTrigger(): boolean {
    return !this.blockFire;
  }

  /** Подбор: срок заново, пауза между пулями с нуля. */
  take(): void {
    this.fireCooldown = 0;
    this.holdLeft = this.numbers.holdMs;
  }

  /** Остаток десяти секунд с записи боя. Автомату нечего помнить. */
  keep(holdLeft: number): void {
    this.holdLeft = this.numbers.holdMs > 0 ? holdLeft : 0;
  }

  /** true — десять секунд вышли в этом кадре. */
  tick(delta: number): boolean {
    if (this.numbers.holdMs <= 0) {
      return false;
    }
    this.holdLeft -= delta;
    if (this.holdLeft > 0) {
      return false;
    }
    this.holdLeft = 0;
    this.fireCooldown = 0;
    this.hush();
    return true;
  }

  pull(delta: number, frame: ShotFrame): void {
    this.stepFire(delta, frame);
    this.stepMuzzle(delta, frame);
  }

  /** Петля гаснет, вспышка этого кадра остаётся. */
  silence(): void {
    this.hush();
  }

  /**
   * Спуск отпущен, кувырок, пауза, смена картинки. Хвост гасится коротко, без
   * щелчка.
   */
  quiet(): void {
    this.silence();
    this.clearPaint();
  }

  clearPaint(): void {
    this.muzzleLife = 0;
    this.muzzle.clear();
  }

  protected hush(): void {}

  protected roar(): void {}

  protected shotSound(): void {}

  private stepFire(delta: number, frame: ShotFrame): void {
    const down = frame.triggerDown;
    if (frame.rolling) {
      if (down) {
        this.blockFire = true;
      }
      this.quiet();
      return;
    }
    if (this.blockFire) {
      if (!down) {
        this.blockFire = false;
        this.fireCooldown = 0;
      }
      this.quiet();
      return;
    }
    this.fireCooldown = Math.max(0, this.fireCooldown - delta);
    if (!down) {
      this.quiet();
      return;
    }
    this.roar();
    if (this.fireCooldown > 0) {
      return;
    }
    this.shoot(frame);
    this.fireCooldown = this.numbers.intervalMs;
  }

  private shoot(frame: ShotFrame): void {
    this.shotSound();
    const spec = this.numbers;
    const muzzle = frame.muzzlePoint();
    const aim = { x: frame.aimX, y: frame.aimY };
    frame.onShot(muzzle, aim, {
      damage: spec.damage,
      reach: spec.reach,
      reachY: spec.reachY,
    });
    const travel = Math.atan2(aim.y - muzzle.y, aim.x - muzzle.x);
    const grip = frame.gripPoint();
    const port = {
      x: grip.x + (muzzle.x - grip.x) * 0.35,
      y: grip.y + (muzzle.y - grip.y) * 0.35,
    };
    ejectCasing(
      this.scene,
      port.x,
      port.y,
      travel,
      casingDepth,
      spec.casingScale,
      spec.casingHeft,
      spec.casingKind,
    );
    this.muzzleLife = spec.muzzleFlashMs;
  }

  /**
   * Вспышка держится всю очередь. На сам выстрел она чуть длиннее, без паузы
   * между пулями.
   */
  private stepMuzzle(delta: number, frame: ShotFrame): void {
    this.muzzleLife = Math.max(0, this.muzzleLife - delta);
    this.muzzle.clear();
    if (frame.rolling || !frame.triggerDown || this.blockFire) {
      return;
    }
    const muzzle = frame.muzzlePoint();
    this.muzzle.paintLine(frame.gripPoint(), muzzle, frame.bodyCovers);
    const hot = this.muzzleLife > 0;
    if (this.tongueOnShot && !hot) {
      return;
    }
    this.muzzle.paintTongue(
      muzzle,
      frame.aimX,
      frame.aimY,
      hot,
      this.tongueAlong,
      this.tongueAcross,
      this.scene.time.now,
    );
  }
}
