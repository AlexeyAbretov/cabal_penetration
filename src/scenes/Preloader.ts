import Phaser from 'phaser';
import { openMarch } from '../campaign/march';
import { hideBootScreen, showBootProgress } from '../bootScreen';
import { queueGameAssets } from '../loadGameAssets';
import { shouldResumeBattle } from '../keep';
import { gameRuntime } from '../runtime';

export class Preloader extends Phaser.Scene {
  constructor() {
    super('Preloader');
  }

  preload(): void {
    const onProgress = (value: number): void => {
      showBootProgress(value);
    };
    this.load.on(Phaser.Loader.Events.PROGRESS, onProgress);
    queueGameAssets(this);
    showBootProgress(this.load.progress);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      this.load.off(Phaser.Loader.Events.PROGRESS, onProgress);
    });
  }

  create(): void {
    showBootProgress(1);
    const runtime = gameRuntime();
    const next = (): void => {
      hideBootScreen();
      if (runtime.skipDifficultyMenu) {
        const march = openMarch(runtime.defaultDifficulty);
        this.scene.start('Game', march);
        return;
      }
      if (shouldResumeBattle()) {
        this.scene.start('Game');
        return;
      }
      this.scene.start('MainMenu');
    };
    // POST_RENDER игры к этому моменту уже мог пройти — ждать его нельзя.
    this.time.delayedCall(0, next);
  }
}
