import Phaser from 'phaser';
import { Machinegun } from './machinegun';
import { Rifle } from './rifle';
import { type ShotFrame, type WeaponId } from './types';
import { Shotgun } from './shotgun';
import { type Weapon } from './weapon';

/**
 * Ствол в руках. Подбор собирает пулемёт или дробовик.
 * Срок вышел или сцена кончилась — снова автомат.
 */
export class WeaponFactory {
  private readonly made = new Map<WeaponId, Weapon>();
  private current: Weapon;
  /** Чья вспышка ещё на кадре. Чужой ствол гасим на следующем шаге. */
  private painted: Weapon | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    this.current = this.make('rifle');
  }

  /**
   * Пулемёт или дробовик на десять секунд. Повторный подбор начинает срок
   * заново.
   */
  equip(kind: Exclude<WeaponId, 'rifle'>): void {
    const next = this.make(kind);
    if (next !== this.current) {
      const blocked = !this.current.acceptsTrigger();
      this.current.silence();
      next.carry(blocked);
      this.current = next;
    }
    next.take();
  }

  /**
   * Тот же ствол и остаток десяти секунд. На границе картинки сцена его не
   * зовёт.
   */
  recall(weapon: WeaponId, holdLeft: number): void {
    const back = weapon === 'rifle' || holdLeft <= 0;
    const next = this.make(back ? 'rifle' : weapon);
    if (next !== this.current) {
      const blocked = !this.current.acceptsTrigger();
      this.current.quiet();
      next.carry(blocked);
      this.current = next;
    }
    next.keep(back ? 0 : holdLeft);
  }

  /**
   * Граница сцены. Оба временных ствола сгорают, даже если десять секунд не
   * вышли.
   */
  burn(): void {
    const next = this.make('rifle');
    if (next !== this.current) {
      const blocked = !this.current.acceptsTrigger();
      this.current.silence();
      next.carry(blocked);
      this.current = next;
    }
    next.take();
  }

  note(): { weapon: WeaponId; holdLeft: number } {
    return { weapon: this.current.id, holdLeft: this.current.hold() };
  }

  /**
   * Сброс очереди в кадр, когда кувырок только начался. Язык гаснет вместе с
   * ней.
   */
  interrupt(triggerHeld: boolean): void {
    this.current.interrupt(triggerHeld);
  }

  /**
   * Зажатая после кувырка кнопка очередь не продолжает. Вспышка листа ждёт
   * нового нажатия.
   */
  acceptsTrigger(): boolean {
    return this.current.acceptsTrigger();
  }

  /** true — десять секунд вышли в этом кадре, в руках снова автомат. */
  step(delta: number, frame: ShotFrame): boolean {
    if (this.painted && this.painted !== this.current) {
      this.painted.clearPaint();
    }
    const expired = this.current.tick(delta);
    if (expired) {
      this.current.clearPaint();
      this.armRifle();
    }
    this.current.pull(delta, frame);
    this.painted = this.current;
    return expired;
  }

  quiet(): void {
    for (const weapon of this.made.values()) {
      weapon.quiet();
    }
    this.painted = null;
  }

  private armRifle(): void {
    const blocked = !this.current.acceptsTrigger();
    const next = this.make('rifle');
    next.carry(blocked);
    next.take();
    this.current = next;
  }

  private make(id: WeaponId): Weapon {
    const found = this.made.get(id);
    if (found) {
      return found;
    }
    const weapon = this.build(id);
    this.made.set(id, weapon);
    return weapon;
  }

  private build(id: WeaponId): Weapon {
    if (id === 'machinegun') {
      return new Machinegun(this.scene);
    }
    if (id === 'shotgun') {
      return new Shotgun(this.scene);
    }
    return new Rifle(this.scene);
  }
}
