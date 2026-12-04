import Phaser from 'phaser';
import {
  registerSoldierAnims,
  soldierSheet,
  soldierSheetReady,
} from '../../soldierSheet';
import type { PlayRun } from './PlayRun';

/**
 * Лист необязателен. Нет файла или размер не контракт — остаётся
 * прямоугольник, загрузчик Phaser при этом не ругается на пустой путь.
 */
export async function attachSoldierSheet(run: PlayRun): Promise<void> {
  let response: Response;
  try {
    response = await fetch(soldierSheet.url, { method: 'HEAD' });
  } catch {
    return;
  }
  if (!response.ok) {
    return;
  }
  const type = response.headers.get('content-type') ?? '';
  if (type.includes('text/html')) {
    return;
  }
  if (run.scene.textures.exists(soldierSheet.key)) {
    mountSoldierSheet(run);
    return;
  }
  run.scene.load.spritesheet(soldierSheet.key, soldierSheet.url, {
    frameWidth: soldierSheet.frameWidth,
    frameHeight: soldierSheet.frameHeight,
  });
  run.scene.load.once(Phaser.Loader.Events.COMPLETE, () =>
    mountSoldierSheet(run),
  );
  run.scene.load.start();
}

function mountSoldierSheet(run: PlayRun): void {
  if (!soldierSheetReady(run.scene)) {
    if (!run.scene.textures.exists(soldierSheet.key)) {
      return;
    }
    const source = run.scene.textures.get(soldierSheet.key).getSourceImage();
    const width = soldierSheet.frameWidth * soldierSheet.columns;
    const height = soldierSheet.frameHeight * soldierSheet.rows;
    console.warn(
      `Лист солдата ${source.width}×${source.height},`,
      `контракт ${width}×${height}.`,
    );
    return;
  }
  registerSoldierAnims(run.scene);
  run.soldier.useSheet();
}
