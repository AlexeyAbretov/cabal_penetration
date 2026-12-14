import type { Ground, GroundTone } from '../../../ground';
import { lerpColor, hash, Pix, stamp } from '../../../gfx/pix';
import type { Rect } from '../../../layout';
import { palette } from '../../../palette';

/**
 * Земля 3-1. Док: светлый бетон от рамки до горизонта,
 * тот же, что площадка 1-4. Выше горизонта только голубое небо.
 */

export function dockGround(): Ground {
  return {
    backdrop: (width, skyH, fieldH) => paintBackdrop(width, skyH, fieldH),
    track: paintTrack,
    at: groundAt,
    rails: () => ({ left: [], right: [], fit: 1 }),
  };
}

function paintBackdrop(w: number, skyH: number, fieldH: number): Pix {
  const pix = new Pix(w, Math.max(1, skyH + fieldH));
  if (skyH > 0) {
    stamp(pix, paintSky(w, skyH), 0, 0);
  }
  if (fieldH > 0) {
    stamp(pix, paintConcrete(w, fieldH, 0), 0, skyH);
  }
  return pix;
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  return paintConcrete(w, h, fieldH);
}

/** Голубое небо. Без облаков, гор и построек. */
function paintSky(w: number, h: number): Pix {
  const pix = new Pix(w, h);
  const band = 4;
  for (let y = 0; y < h; y += 1) {
    const t = (Math.floor(y / band) * band) / Math.max(1, h);
    const color = lerpColor(palette.skyDeep, palette.skyLite, t);
    pix.fill(0, y, w, 1, color);
  }
  return pix;
}

/** Бетон. y0 — строка поля: дорожка продолжает ту же крошку. */
function paintConcrete(w: number, h: number, y0: number): Pix {
  const pix = new Pix(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      pix.px(x, y, concreteTone(x, y0 + y));
    }
  }
  return pix;
}

/**
 * Светлый бетон площадки 1-4.
 * Крапинки, как у газона: без швов плит.
 */
function concreteTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 53 === 0) {
    return palette.stone;
  }
  if (n % 37 === 0) {
    return palette.pebble;
  }
  if (n % 29 === 0) {
    return palette.cream;
  }
  if (n % 17 === 0) {
    return palette.stoneLite;
  }
  return palette.ironLite;
}

function groundAt(x: number, y: number, field: Rect, track: Rect): GroundTone {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (yi >= track.y) {
    const gy = field.height + (yi - track.y);
    return { tone: concreteTone(xi - track.x, gy), dirt: true };
  }
  const gy = yi - field.y;
  if (gy < 0) {
    return { tone: palette.sky, dirt: false };
  }
  return { tone: concreteTone(xi - field.x, gy), dirt: true };
}
