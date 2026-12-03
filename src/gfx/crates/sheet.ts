import Phaser from 'phaser';
import { palette } from '../../palette';
import { crateMilitary, crateSupply } from './constants';
import { blit } from '../blit';
import { cropOpaque, Pix } from '../pix';

/**
 * Ящики PixelLab. Трещины на живом — код.
 * Военный: crates/military/crate.png и animations/frame_*.png
 * Жёлтая стопка: crates/supply/supply-crate.png и animation/frame_*.png
 */
export type CrateLook = 'military' | 'supply';

type Look = {
  idleKey: string;
  idle: string;
  frames: readonly string[];
  frameRate: number;
  breakKey: string;
};

const looks: Record<CrateLook, Look> = {
  military: {
    idleKey: 'crate-military',
    idle: 'assets/crates/military/crate.png',
    frames: [
      'assets/crates/military/animations/frame_000.png',
      'assets/crates/military/animations/frame_001.png',
      'assets/crates/military/animations/frame_002.png',
      'assets/crates/military/animations/frame_003.png',
      'assets/crates/military/animations/frame_004.png',
      'assets/crates/military/animations/frame_005.png',
      'assets/crates/military/animations/frame_006.png',
      'assets/crates/military/animations/frame_007.png',
      'assets/crates/military/animations/frame_008.png',
    ],
    frameRate: crateMilitary.frameRate,
    breakKey: 'crate-military-break',
  },
  supply: {
    idleKey: 'crate-supply',
    idle: 'assets/crates/supply/supply-crate.png',
    frames: [
      'assets/crates/supply/animation/frame_000.png',
      'assets/crates/supply/animation/frame_001.png',
      'assets/crates/supply/animation/frame_002.png',
      'assets/crates/supply/animation/frame_003.png',
      'assets/crates/supply/animation/frame_004.png',
      'assets/crates/supply/animation/frame_005.png',
      'assets/crates/supply/animation/frame_006.png',
      'assets/crates/supply/animation/frame_007.png',
      'assets/crates/supply/animation/frame_008.png',
    ],
    frameRate: crateSupply.frameRate,
    breakKey: 'crate-supply-break',
  },
};

export function crateIdleKey(look: CrateLook): string {
  return looks[look].idleKey;
}

export function crateBreakKey(look: CrateLook): string {
  return looks[look].breakKey;
}

export function crateReady(scene: Phaser.Scene, look: CrateLook): boolean {
  return scene.textures.exists(looks[look].idleKey);
}

export function loadCrateLook(scene: Phaser.Scene, look: CrateLook): void {
  const spec = looks[look];
  if (!scene.textures.exists(spec.idleKey)) {
    scene.load.image(spec.idleKey, spec.idle);
  }
  spec.frames.forEach((url, index) => {
    const key = frameKey(look, index);
    if (!scene.textures.exists(key)) {
      scene.load.image(key, url);
    }
  });
}

/**
 * Ролик слома. После rebake текстур кадры пересобираются: старую запись
 * снимаем, иначе play() падает на sourceSize.
 */
export function registerCrateAnim(scene: Phaser.Scene, look: CrateLook): void {
  const spec = looks[look];
  const frames = spec.frames
    .map((_, index) => frameKey(look, index))
    .filter((key) => scene.textures.exists(key));
  if (frames.length === 0) {
    return;
  }
  if (scene.anims.exists(spec.breakKey)) {
    scene.anims.remove(spec.breakKey);
  }
  scene.anims.create({
    key: spec.breakKey,
    frames: frames.map((key) => ({ key })),
    frameRate: spec.frameRate,
    repeat: 0,
  });
}

function frameKey(look: CrateLook, index: number): string {
  return `${looks[look].idleKey}-${index}`;
}

type Sheet = {
  pix: Pix;
  x: number;
  y: number;
  w: number;
  h: number;
};

const stamps = new Map<CrateLook, Sheet>();

export function captureCrateSheet(scene: Phaser.Scene): void {
  for (const look of ['military', 'supply'] as const) {
    if (stamps.has(look)) {
      continue;
    }
    const spec = looks[look];
    rebakeCrateTexture(scene, spec.idleKey);
    spec.frames.forEach((_, index) => {
      rebakeCrateTexture(scene, frameKey(look, index));
    });
    const sheet = readSheet(scene, spec.idleKey);
    if (sheet) {
      stamps.set(look, sheet);
      registerCrateAnim(scene, look);
    }
  }
}

/** Кадр листа как есть. Глубина его не уменьшает. */
export function crateSheetSize(
  look: CrateLook,
): { w: number; h: number } | null {
  const stamp = stamps.get(look);
  if (!stamp) {
    return null;
  }
  return { w: stamp.pix.w, h: stamp.pix.h };
}

/** Копия кадра пиксель в пиксель. */
export function copyCrateSheet(look: CrateLook): Pix | null {
  const stamp = stamps.get(look);
  if (!stamp) {
    return null;
  }
  const out = new Pix(stamp.pix.w, stamp.pix.h);
  out.data.set(stamp.pix.data);
  return out;
}

/**
 * Снимает прозрачные уголки и обводку экспорта: пиксель контура у пустоты.
 */
function rebakeCrateTexture(scene: Phaser.Scene, key: string): void {
  const pix = textureToPix(scene, key);
  if (!pix) {
    return;
  }
  stripCrateKeyline(pix);
  const trimmed = cropOpaque(pix)?.pix ?? pix;
  if (scene.textures.exists(key)) {
    const tex = scene.textures.get(key);
    if (!(tex instanceof Phaser.Textures.CanvasTexture)) {
      scene.textures.remove(key);
    }
  }
  blit(scene, key, trimmed);
}

function readSheet(scene: Phaser.Scene, key: string): Sheet | null {
  const pix = textureToPix(scene, key);
  if (!pix) {
    return null;
  }
  const box = opaqueBox(pix);
  if (!box) {
    return null;
  }
  return { pix, ...box };
}

function textureToPix(scene: Phaser.Scene, key: string): Pix | null {
  if (!scene.textures.exists(key)) {
    return null;
  }
  const source = scene.textures.get(key).getSourceImage();
  if (
    !(source instanceof HTMLImageElement) &&
    !(source instanceof HTMLCanvasElement)
  ) {
    return null;
  }
  const w =
    source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const h =
    source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (w < 1 || h < 1) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  const pix = new Pix(w, h);
  pix.data.set(ctx.getImageData(0, 0, w, h).data);
  return pix;
}

/** Контур PixelLab у прозрачности — не краска и не заслон. */
function stripCrateKeyline(pix: Pix): void {
  const d = pix.data;
  const w = pix.w;
  const h = pix.h;
  const line = palette.line;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (d[i + 3]! < 128) {
        continue;
      }
      const color = (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!;
      if (color !== line) {
        continue;
      }
      if (!touchesTransparent(d, w, h, x, y)) {
        continue;
      }
      d[i + 3] = 0;
    }
  }
}

function touchesTransparent(
  d: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
): boolean {
  for (const [nx, ny] of [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ] as const) {
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
      return true;
    }
    if (d[(ny * w + nx) * 4 + 3]! < 128) {
      return true;
    }
  }
  return false;
}

function opaqueBox(
  pix: Pix,
): { x: number; y: number; w: number; h: number } | null {
  let minX = pix.w;
  let minY = pix.h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < pix.h; y += 1) {
    for (let x = 0; x < pix.w; x += 1) {
      if (pix.data[(y * pix.w + x) * 4 + 3]! < 128) {
        continue;
      }
      if (x < minX) {
        minX = x;
      }
      if (y < minY) {
        minY = y;
      }
      if (x > maxX) {
        maxX = x;
      }
      if (y > maxY) {
        maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return null;
  }
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}
