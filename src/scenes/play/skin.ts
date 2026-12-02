import Phaser from 'phaser';

export type Skin = {
  key: string;
  w: number;
  h: number;
  mask: Uint8Array;
};

/**
 * Своя копия листа. Дырки пишутся в неё и не делятся
 * между копиями.
 */
export function copySkin(
  scene: Phaser.Scene,
  srcKey: string,
  destKey: string,
): Skin {
  const source = scene.textures.get(srcKey).getSourceImage();
  const image = source as CanvasImageSource & {
    width: number;
    height: number;
  };
  const w = image.width;
  const h = image.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('копия листа не создана');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0);
  if (scene.textures.exists(destKey)) {
    scene.textures.remove(destKey);
  }
  const added = scene.textures.addCanvas(destKey, canvas);
  if (!added) {
    throw new Error('копия листа не создана');
  }
  added.setFilter(Phaser.Textures.FilterMode.NEAREST);
  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i += 1) {
    mask[i] = data[i * 4 + 3]! > 20 ? 1 : 0;
  }
  return { key: destKey, w, h, mask };
}

/**
 * Ближайший плотный пиксель. Крест часто попадает в щель листа:
 * след садится на краску рядом.
 */
export function solidSeat(
  mask: Uint8Array,
  w: number,
  h: number,
  u: number,
  v: number,
): { u: number; v: number } | null {
  const cx = Math.round(u * w);
  const cy = Math.round(v * h);
  const found = nearest(mask, w, h, cx, cy, 8);
  if (!found) {
    return null;
  }
  return { u: (found.x + 0.5) / w, v: (found.y + 0.5) / h };
}

export function mix(
  data: Uint8ClampedArray,
  i: number,
  color: number,
  t: number,
): void {
  const r = (color >> 16) & 255;
  const g = (color >> 8) & 255;
  const b = color & 255;
  data[i] = Math.round(data[i]! + (r - data[i]!) * t);
  data[i + 1] = Math.round(data[i + 1]! + (g - data[i + 1]!) * t);
  data[i + 2] = Math.round(data[i + 2]! + (b - data[i + 2]!) * t);
}

export function oval(
  w: number,
  h: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  plot: (x: number, y: number) => void,
): void {
  if (rx <= 0 || ry <= 0) {
    return;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(h - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) {
        plot(x, y);
      }
    }
  }
}

function nearest(
  mask: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
): { x: number; y: number } | null {
  if (solidAt(mask, w, h, cx, cy)) {
    return { x: cx, y: cy };
  }
  let bestX = 0;
  let bestY = 0;
  let best = Infinity;
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (!solidAt(mask, w, h, x, y)) {
        continue;
      }
      const dist = dx * dx + dy * dy;
      if (dist >= best) {
        continue;
      }
      best = dist;
      bestX = x;
      bestY = y;
    }
  }
  if (best === Infinity) {
    return null;
  }
  return { x: bestX, y: bestY };
}

function solidAt(
  mask: Uint8Array,
  w: number,
  h: number,
  x: number,
  y: number,
): boolean {
  if (x < 0 || y < 0 || x >= w || y >= h) {
    return false;
  }
  return mask[y * w + x] === 1;
}
