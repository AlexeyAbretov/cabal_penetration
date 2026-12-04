import Phaser from 'phaser';
import { PlayRun } from './PlayRun';

/** Бой на картинке маршрута. Логика — в PlayRun и модулях play/. */
export class Play extends Phaser.Scene {
  private readonly run = new PlayRun(this);

  constructor() {
    super('Game');
  }

  init(data?: object): void {
    this.run.init(data);
  }

  create(): void {
    this.run.create();
  }

  update(time: number, delta: number): void {
    this.run.update(time, delta);
  }
}
