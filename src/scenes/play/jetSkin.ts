import Phaser from 'phaser';
import { palette } from '../../constants';

export type JetSkin = {
  key: string;
  w: number;
  h: number;
  mask: Uint8Array;
};

/**
 * Своя копия листа. Отверстия и вмятины пишутся в неё и не делятся
 * между самолётами.
 */
export function copyJetSheet(
  scene: Phaser.Scene,
  srcKey: string,
  destKey: string,
): JetSkin {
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
    throw new Error('холст самолёта не создан');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0);
  if (scene.textures.exists(destKey)) {
    scene.textures.remove(destKey);
  }
  const added = scene.textures.addCanvas(destKey, canvas);
  if (!added) {
    throw new Error('холст самолёта не создан');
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
 * Обрезает пустое поле листа. Подошва становится нижним пикселем корпуса,
 * размер на экране — размер рисунка, без масштаба.
 * Повтор того же ключа лист не пересобирает.
 */
export function fitJetSheet(scene: Phaser.Scene, srcKey: string): string {
  const destKey = `${srcKey}-fit`;
  if (scene.textures.exists(destKey)) {
    return destKey;
  }
  const source = scene.textures.get(srcKey).getSourceImage();
  const image = source as CanvasImageSource & {
    width: number;
    height: number;
  };
  const w = image.width;
  const h = image.height;
  const full = document.createElement('canvas');
  full.width = w;
  full.height = h;
  const ctx = full.getContext('2d');
  if (!ctx) {
    throw new Error('холст самолёта не создан');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3]! <= 20) {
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
  if (maxX < 0) {
    return srcKey;
  }
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const out = canvas.getContext('2d');
  if (!out) {
    throw new Error('холст самолёта не создан');
  }
  out.imageSmoothingEnabled = false;
  out.drawImage(full, minX, minY, cw, ch, 0, 0, cw, ch);
  const added = scene.textures.addCanvas(destKey, canvas);
  if (!added) {
    throw new Error('холст самолёта не создан');
  }
  added.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return destKey;
}

/**
 * Ближайший плотный пиксель. Крест часто попадает в щель между крылом
 * и фюзеляжем: след садится на металл рядом.
 */
export function jetSeat(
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

/** Вмятина темнит металл. Отверстие выедает середину и оставляет кромку. */
export function stampJet(
  scene: Phaser.Scene,
  key: string,
  mask: Uint8Array,
  u: number,
  v: number,
  hole: boolean,
): void {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const w = tex.width;
  const h = tex.height;
  const ctx = tex.context;
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  const cx = u * w;
  const cy = v * h;
  if (hole) {
    punch(data, mask, w, h, cx, cy);
  } else {
    dent(data, w, h, cx, cy);
  }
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
  oval(w, h, cx, cy, 5.4, 3.6, (x, y) => {
    const i = (y * w + x) * 4;
    if (data[i + 3]! < 20) {
      return;
    }
    mix(data, i, palette.line, 0.46);
  });
  const hx = Math.round(cx - 2.2);
  const hy = Math.round(cy - 1.4);
  if (hx < 0 || hy < 0 || hx >= w || hy >= h) {
    return;
  }
  const i = (hy * w + hx) * 4;
  if (data[i + 3]! < 20) {
    return;
  }
  mix(data, i, palette.ironLite, 0.7);
}

function punch(
  data: Uint8ClampedArray,
  mask: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
): void {
  oval(w, h, cx, cy, 4.2, 3.1, (x, y) => {
    const i = (y * w + x) * 4;
    if (data[i + 3]! < 20) {
      return;
    }
    mix(data, i, palette.line, 0.72);
  });
  const bx = Math.round(cx - 2.4);
  const by = Math.round(cy - 1.6);
  if (bx >= 0 && by >= 0 && bx < w && by < h) {
    const i = (by * w + bx) * 4;
    if (data[i + 3]! >= 20) {
      mix(data, i, palette.ironLite, 0.85);
    }
  }
  oval(w, h, cx, cy, 2.1, 1.7, (x, y) => {
    const i = (y * w + x) * 4;
    if (data[i + 3]! < 20) {
      return;
    }
    data[i + 3] = 0;
    mask[y * w + x] = 0;
  });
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

function mix(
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

function oval(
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
