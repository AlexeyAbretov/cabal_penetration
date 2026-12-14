import Phaser from 'phaser';
import { palette } from '../palette';
import { hash } from '../gfx/pix';
import { mix, oval } from '../gfx/skin';

/**
 * След пули на листе контейнера.
 * Вмятина темнит металл, от той же точки идут трещины.
 * Дыры нет: след только красит плотный пиксель.
 */
export function stampContainerScar(
  scene: Phaser.Scene,
  key: string,
  u: number,
  v: number,
  index: number,
): void {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const w = tex.width;
  const h = tex.height;
  if (w < 2 || h < 2) {
    return;
  }
  const ctx = tex.context;
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  const cx = u * w;
  const cy = v * h;
  dent(data, w, h, cx, cy);
  const span = Math.max(4, Math.min(Math.round(Math.min(w, h) * 0.2), 16));
  const dir = hash(index, 7) % 8;
  fissure(data, w, h, cx, cy, dir, span, index);
  fissure(
    data,
    w,
    h,
    cx,
    cy,
    dir + 3,
    Math.max(3, Math.round(span * 0.45)),
    index + 11,
  );
  ctx.putImageData(image, 0, 0);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function dent(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
): void {
  const rx = Math.max(1.8, Math.min(w * 0.055, 6.5));
  const ry = Math.max(1.4, Math.min(h * 0.05, 4.5));
  oval(w, h, cx, cy, rx, ry, (x, y) => {
    const i = (y * w + x) * 4;
    if (data[i + 3]! < 20) {
      return;
    }
    mix(data, i, palette.line, 0.48);
  });
  ink(
    data,
    w,
    h,
    Math.round(cx - rx * 0.45),
    Math.round(cy - ry * 0.4),
    palette.ironLite,
    0.7,
  );
}

function fissure(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  dir: number,
  span: number,
  index: number,
): void {
  const step = dirStep(dir);
  let x = Math.round(x0);
  let y = Math.round(y0);
  for (let i = 0; i < span; i += 1) {
    const jx = (hash(index, i) % 3) - 1;
    const jy = (hash(i, index + 2) % 3) - 1;
    ink(data, w, h, x + jx, y + jy, palette.line, 0.78);
    if (hash(x + index, i) % 2 === 0) {
      ink(data, w, h, x + jx + step.x, y + jy, palette.joint, 0.55);
    }
    x += step.x;
    y += step.y;
    if (hash(index, i + 5) % 4 === 0) {
      x += (hash(i, index) % 3) - 1;
    }
  }
}

function dirStep(dir: number): { x: number; y: number } {
  const i = ((dir % 8) + 8) % 8;
  const xs = [1, 1, 0, -1, -1, -1, 0, 1];
  const ys = [0, 1, 1, 1, 0, -1, -1, -1];
  return { x: xs[i] ?? 1, y: ys[i] ?? 0 };
}

function ink(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  color: number,
  t: number,
): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= w || yi >= h) {
    return;
  }
  const i = (yi * w + xi) * 4;
  if (data[i + 3]! < 20) {
    return;
  }
  mix(data, i, color, t);
}
