import { crateMilitary, crateSupply, palette } from '../../constants';
import { hash, Pix } from './pix';
import { copyCrateSheet, type CrateLook } from './crateSheet';

/** Лист PixelLab + трещины, иначе цветной ящик. */
export function paintCrate(
  w: number,
  h: number,
  stage: number,
  flash: boolean,
  look: CrateLook = 'military',
): Pix {
  const fromSheet = copyCrateSheet(look);
  const pix = fromSheet ?? paintCrateFallback(w, h, stage, flash, look);
  if (!fromSheet) return pix;
  if (stage > 0) applyCrateScar(pix, stage);
  if (flash) inkFlash(pix);
  return pix;
}

const crateLip = {
  military: crateMilitary.lip,
  supply: crateSupply.lip,
} as const;

/**
 * Низ кейса с рваным срезом. Долю задаёт lip вида. Холст и подошва те же,
 * что у целого — как у сломанной бочки.
 */
export function paintCrateScrap(
  w: number,
  h: number,
  look: CrateLook = 'military',
): Pix {
  const pix = copyCrateSheet(look) ?? paintCrateFallback(w, h, 0, false, look);
  const width = pix.w;
  const height = pix.h;
  const cy = (height - 1) * crateLip[look];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!solid(pix, x, y)) continue;
      const edge = crateLipY(x, cy);
      if (y < edge) {
        pix.erase(x, y);
        continue;
      }
      if (y < edge + 2 && hash(x, y) % 4 === 0) {
        pix.erase(x, y);
        continue;
      }
      if (y <= edge + 1)
        pix.px(
          x,
          y,
          hash(x, y) % 2 === 0 ? palette.wheelShade : palette.shutterDark,
        );
    }
  }
  for (let x = 0; x < width; x += 1) {
    if (hash(x, 4) % 3 !== 0) continue;
    const top = crateLipY(x, cy);
    const lip = Math.round(top);
    if (!solid(pix, x, Math.min(height - 1, lip))) continue;
    const n = 1 + (hash(x, 6) % 3);
    for (let k = 1; k <= n; k += 1) {
      const yy = lip - k;
      if (yy < 0) continue;
      let tone: number = palette.tankTurret;
      if (k === n) tone = palette.glassLite;
      else if (hash(x, k) % 2 === 0) tone = palette.shutter;
      pix.px(x, yy, tone);
    }
  }
  return pix;
}

/** Верх оставшейся половины. Столбик то короче, то торчит щепкой. */
function crateLipY(x: number, cy: number): number {
  const n = hash(Math.round(x), 9);
  let y = cy + ((n % 5) - 2);
  if (n % 5 === 0) y += 2 + (n % 3);
  return y;
}

function paintCrateFallback(
  w: number,
  h: number,
  stage: number,
  flash: boolean,
  look: CrateLook,
): Pix {
  const pix = new Pix(w, h);
  const whole = look === 'supply' ? palette.star : palette.crate;
  const body = flash
    ? palette.ink
    : stage === 2
      ? palette.crateCrit
      : stage === 1
        ? palette.crateHurt
        : whole;
  pix.fill(0, 0, w, h, body);
  if (flash) return pix;
  pix.fill(
    0,
    Math.round(h * 0.28),
    w,
    Math.max(3, Math.round(h * 0.16)),
    palette.crateBand,
  );
  if (stage >= 1) {
    pix.fill(Math.round(w * 0.38), 0, 2, Math.max(2, h), palette.crateCrit);
  }
  if (stage >= 2) {
    pix.fill(0, Math.round(h * 0.58), Math.max(2, w), 2, palette.ink);
  }
  return pix;
}

/**
 * Тёмные сколы по листу. Не ведём трещины по рёбрам корпуса — иначе полосы.
 */
export function applyCrateScar(pix: Pix, stage: number): void {
  const w = pix.w;
  const h = pix.h;
  const lid = Math.round(h * 0.17);
  crack(pix, Math.round(w * 0.1), lid, Math.round(w * 0.9), lid + 1);
  crack(
    pix,
    Math.round(w * 0.14),
    Math.round(h * 0.3),
    Math.round(w * 0.38),
    Math.max(2, h - 2),
  );
  crack(
    pix,
    Math.round(w * 0.86),
    Math.round(h * 0.26),
    Math.round(w * 0.56),
    Math.max(2, h - 3),
  );
  scratch(pix, Math.round(w * 0.33), Math.round(h * 0.46), 2, 2);
  scratch(pix, Math.round(w * 0.67), Math.round(h * 0.5), 2, 2);
  if (stage < 2) return;
  crack(
    pix,
    Math.round(w * 0.24),
    Math.round(h * 0.5),
    Math.round(w * 0.74),
    Math.round(h * 0.53),
  );
  crack(
    pix,
    Math.round(w * 0.46),
    Math.round(h * 0.12),
    Math.round(w * 0.52),
    Math.max(2, h - 2),
  );
  scratch(pix, Math.round(w * 0.2), Math.round(h * 0.62), 3, 2);
  scratch(pix, Math.round(w * 0.78), Math.round(h * 0.36), 3, 2);
  scratch(pix, Math.round(w * 0.5), Math.round(h * 0.22), 2, 3);
}

function inkFlash(pix: Pix): void {
  const d = pix.data;
  const r = (palette.ink >> 16) & 255;
  const g = (palette.ink >> 8) & 255;
  const b = palette.ink & 255;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 128) continue;
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
}

function crack(pix: Pix, x0: number, y0: number, x1: number, y1: number): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps;
    const x = Math.round(x0 + (x1 - x0) * t + ((hash(s, x0) % 3) - 1));
    const y = Math.round(y0 + (y1 - y0) * t + ((hash(y0, s) % 3) - 1));
    if (!solid(pix, x, y)) continue;
    pix.px(x, y, palette.line);
    if (solid(pix, x + 1, y) && hash(x, y) % 2 === 0)
      pix.px(x + 1, y, palette.joint);
    if (solid(pix, x, y + 1) && hash(y, x) % 3 === 0)
      pix.px(x, y + 1, palette.crateCrit);
  }
}

function scratch(
  pix: Pix,
  cx: number,
  cy: number,
  rw: number,
  rh: number,
): void {
  for (let dy = -rh; dy <= rh; dy += 1) {
    for (let dx = -rw; dx <= rw; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (!solid(pix, x, y)) continue;
      const e = (dx * dx) / (rw * rw) + (dy * dy) / (rh * rh);
      if (e > 1) continue;
      pix.px(
        x,
        y,
        hash(x, y) % 2 === 0 ? palette.wheelShade : palette.barTrack,
      );
    }
  }
}

function solid(pix: Pix, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= pix.w || y >= pix.h) return false;
  return pix.data[(y * pix.w + x) * 4 + 3]! > 16;
}
