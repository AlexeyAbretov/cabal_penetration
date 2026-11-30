import Phaser from 'phaser';

/** Минимальная сцена: сразу передаёт очередь Preloader. */
export class Boot extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.scene.start('Preloader');
  }
}
