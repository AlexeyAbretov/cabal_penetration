import Phaser from 'phaser';
import { openMarch } from '../campaign/march';
import { hideBootScreen, showBootProgress } from '../bootScreen';
import { queueGameAssets } from '../loadGameAssets';
import { matchesPicketRows } from '../campaign/picture';
import { rangePicture } from '../campaign/levels/1_village';
import { readKeep, shouldResumeBattle } from '../keep';
import { gameRuntime } from '../runtime';
import { motion11 } from '../world/motion11';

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
    if (gameRuntime().isRange) {
      this.load.image(motion11.backdrop, 'assets/live-field-plus.png');
    }
    showBootProgress(this.load.progress);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      this.load.off(Phaser.Loader.Events.PROGRESS, onProgress);
    });
  }

  create(): void {
    showBootProgress(1);
    const runtime = gameRuntime();
    const next = (): void => {
      if (runtime.projectedVillage) {
        const kept = readKeep();
        if (
          kept?.v === 1 &&
          !kept.fresh &&
          Array.isArray(kept.pickets) &&
          !matchesPicketRows(rangePicture, kept.pickets)
        ) {
          // Не перезаписываем чужой ряд четырьмя секциями при создании боя.
          const label = document.getElementById('boot-label');
          if (label) {
            label.textContent =
              'Штакетник в снимке отличается от 1-1 Г+. ' +
              'Снимок сохранён. Для нового боя откройте отдельную вкладку.';
          }
          return;
        }
      }
      hideBootScreen();
      // Переданный March означает новый заход и пропускает чтение вкладки.
      if (runtime.projectedVillage) {
        this.scene.start('Game');
        return;
      }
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
