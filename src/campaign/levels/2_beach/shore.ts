import type { GroundTone } from '../../../ground';
import { hash, lerpColor, Pix } from '../../../gfx/pix';
import type { Rect } from '../../../layout';
import { palette } from '../../../palette';

/**
 * Песок, вода и небо пляжа. Одна заливка на 2-1 и 2-2.
 * Мыс — в headland: на 2-1 он далеко справа, на 2-2 тот же и ближе.
 */

export function paintBeachSky(w: number, h: number): Pix {
  const pix = new Pix(w, h);
  const band = 4;
  for (let y = 0; y < h; y += 1) {
    const t = (Math.floor(y / band) * band) / Math.max(1, h);
    const color = lerpColor(palette.beachSky, palette.beachSkyLite, t);
    pix.fill(0, y, w, 1, color);
  }
  return pix;
}

export function sandTone(
  x: number,
  y: number,
  high: boolean,
  damp: boolean,
): number {
  const n = hash(x, y);
  if (n % 67 === 0) {
    return palette.pebble;
  }
  if (damp && n % 4 === 0) {
    return palette.sandWet;
  }
  if (n % 23 === 0) {
    return high ? palette.sand : palette.sandDark;
  }
  if (n % 11 === 0) {
    return palette.sandLite;
  }
  return high ? palette.sandLite : palette.sand;
}

export function waterTone(x: number, y: number, shallow: boolean): number {
  const block = ((x >> 1) ^ (y >> 1)) & 1;
  if (shallow) {
    return block ? palette.seaLite : palette.sea;
  }
  if (hash(x, y) % 19 === 0) {
    return palette.seaLite;
  }
  return block ? palette.sea : palette.seaDeep;
}

export function foamTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 5 === 0) {
    return palette.creamLite;
  }
  if (n % 2 === 0) {
    return palette.seaLite;
  }
  return palette.sea;
}

export function wetTone(x: number, y: number): number {
  return hash(x, y) % 3 === 0 ? palette.sandWet : palette.sandDark;
}

export function fillSolid(
  w: number,
  h: number,
  colorAt: (x: number, y: number) => number,
): Pix {
  const pix = new Pix(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      pix.px(x, y, colorAt(x, y));
    }
  }
  return pix;
}

/** Редкие былинки и камешки. Вода, уступ и скала их не берут. */
export function paintTufts(
  pix: Pix,
  h: number,
  blocked: (x: number, y: number) => boolean,
): void {
  const step = 16;
  for (let y = step; y < h - 2; y += step) {
    for (let x = 6; x < pix.w - 2; x += step) {
      const jx = x + (hash(x, y) % 11) - 5;
      const jy = y + (hash(y, x) % 9) - 4;
      if (jy < 2 || jy >= h) {
        continue;
      }
      if (blocked(jx, jy) || blocked(jx, jy - 2)) {
        continue;
      }
      if (hash(jx, jy) % 2 === 0) {
        blade(pix, jx, jy);
      }
      if (hash(jx, jy + 8) % 9 === 0) {
        pix.px(jx + 3, jy, palette.pebble);
        pix.px(jx + 4, jy, palette.stone);
      }
    }
  }
}

function blade(pix: Pix, x: number, y: number): void {
  const h = 2 + (hash(x, y) % 3);
  for (let k = 0; k < h; k += 1) {
    const color = k === 0 ? palette.grassDark : palette.grass;
    pix.px(x, y - k, color);
    if (k === 0) {
      pix.px(x + 1, y, palette.grassDark);
    }
  }
  if (hash(x, y + 3) % 2 === 0) {
    pix.px(x - 1, y - 1, palette.grassLite);
  }
}

export type WaterKind = 'deep' | 'shallow' | 'foam' | 'wet' | null;

/** Глубь, мелководье и пена. Мокрый песок — уже берег. */
export function isOpenWater(kind: WaterKind): boolean {
  return kind === 'deep' || kind === 'shallow' || kind === 'foam';
}

/** Клетка земли пляжа. null — небо, выше поля. */
export function beachLocal(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
): { x: number; y: number; w: number; h: number } | null {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const onTrack = yi >= track.y;
  const gy = onTrack ? field.height + (yi - track.y) : yi - field.y;
  if (gy < 0) {
    return null;
  }
  return {
    x: xi - (onTrack ? track.x : field.x),
    y: gy,
    w: field.width,
    h: field.height,
  };
}

export function sampleBeach(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
  colorAt: (lx: number, ly: number, w: number, fieldH: number) => number,
): GroundTone {
  const local = beachLocal(x, y, field, track);
  if (!local) {
    return { tone: palette.sand, dirt: false };
  }
  return {
    tone: colorAt(local.x, local.y, local.w, local.h),
    dirt: false,
  };
}
