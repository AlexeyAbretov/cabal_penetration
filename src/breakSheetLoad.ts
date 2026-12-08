import Phaser from 'phaser';

/** Целый кадр, ролик слома и кучи. Ключи и пути задаёт лист. */
export function loadBreakSheet(
  scene: Phaser.Scene,
  idleKey: string,
  idleUrl: string,
  frameKey: (index: number) => string,
  frames: readonly string[],
  ruinKey: (variant: number) => string,
  ruins: readonly string[],
): void {
  if (!scene.textures.exists(idleKey)) {
    scene.load.image(idleKey, idleUrl);
  }
  frames.forEach((url, index) => {
    const key = frameKey(index);
    if (!scene.textures.exists(key)) {
      scene.load.image(key, url);
    }
  });
  ruins.forEach((url, index) => {
    const key = ruinKey(index);
    if (!scene.textures.exists(key)) {
      scene.load.image(key, url);
    }
  });
}

export function registerBreakAnim(
  scene: Phaser.Scene,
  key: string,
  frameKey: (index: number) => string,
  frameCount: number,
  frameRate: number,
): void {
  if (scene.anims.exists(key)) {
    return;
  }
  scene.anims.create({
    key,
    frames: Array.from({ length: frameCount }, (_, index) => ({
      key: frameKey(index),
    })),
    frameRate,
    repeat: 0,
  });
}
