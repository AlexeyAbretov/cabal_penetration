import { arch, house, palette } from '../../constants';
import { drawFacadeRemains, remainsHeight } from './buildings';
import { hash, inkOutline, Pix } from './pix';
import { stampArchSheet } from './archSheet';

/**
 * Каменная арка в перспективе Cabal: два столба, сегментная перемычка.
 * Стадии 1–3 — только трещины, без прозрачных дыр.
 */
export function paintArch(w: number, h: number, stage = 0): Pix {
  const pix = new Pix(w, h);
  const base = Math.max(3, Math.round(h * 0.12));
  const pillarW = Math.max(5, Math.round(w * 0.22));
  const gap = Math.max(4, w - pillarW * 2 - 2);
  const leftX = 1;
  const rightX = w - 1 - pillarW;
  const archTop = Math.max(base + 4, Math.round(h * 0.28));
  const shaftH = h - base - archTop;

  pix.fill(leftX, h - base, w - 2, base, palette.brickDark);
  pix.fill(leftX, h - base, w - 2, 1, palette.mortar);

  const pillars: [number, number, number, number][] = [
    [leftX, archTop, pillarW, shaftH],
    [rightX, archTop, pillarW, shaftH],
  ];
  for (const [px, py, pw, ph] of pillars) {
    pix.fill(px, py, pw, ph, palette.wall);
    pix.fill(px, py, 1, ph, palette.wallLite);
    pix.fill(px + pw - 1, py, 1, ph, palette.wallBand);
    for (let y = py + 4; y < py + ph - 2; y += 6) {
      const seam = (y + hash(px, y)) % 11 < 2;
      pix.fill(px + 1, y, pw - 2, 1, seam ? palette.mortar : palette.pebble);
    }
    const n = 2 + (hash(px, ph) % 3);
    for (let s = 1; s < n; s += 1) {
      const ly = py + Math.round((ph * s) / n);
      pix.px(px + Math.round(pw * 0.5), ly, palette.joint);
    }
  }

  const lintelH = Math.max(4, Math.round(h * 0.09));
  const lintelY = archTop - lintelH + 1;
  pix.fill(leftX, lintelY, w - 2, lintelH, palette.pebble);
  pix.fill(leftX, lintelY, w - 2, 1, palette.creamLite);
  pix.fill(leftX, lintelY + lintelH - 1, w - 2, 1, palette.brickDark);

  const openTop = lintelY + 2;
  const openBot = archTop + Math.round(shaftH * 0.15);
  const steps = Math.max(4, Math.round(gap / 5));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const cy = Math.round(openBot - (openBot - openTop) * t * t);
    const span = Math.max(2, Math.round(gap * (0.35 + 0.65 * t)));
    const cx = leftX + pillarW + Math.round((gap - span) / 2);
    for (let x = cx; x < cx + span; x += 1) {
      if (x < leftX + pillarW || x > rightX - 1) continue;
      pix.px(x, cy, palette.dirtDark);
      if (cy > openTop && cy < openBot - 1) pix.px(x, cy + 1, palette.joint);
    }
  }

  pix.fill(leftX + pillarW - 1, openTop, 2, 2, palette.creamDark);
  pix.fill(rightX - 1, openTop, 2, 2, palette.creamDark);

  if (stage > 0) applyArchScar(pix, stage);
  inkOutline(pix, palette.line);
  return pix;
}

/** Лист PixelLab + трещины кодом, иначе запасная отрисовка. */
export function paintArchFrame(w: number, h: number, stage = 0): Pix {
  const fromSheet = stampArchSheet(w, h);
  if (fromSheet) {
    if (stage > 0) applyArchScar(fromSheet, stage);
    return fromSheet;
  }
  return paintArch(w, h, stage);
}

/** Низкая куча щебня после обрушения. */
export function paintArchScrap(w: number, h: number): Pix {
  const pix = new Pix(w, h);
  const top = Math.round(h * (1 - house.plinth));
  for (let x = 1; x < w - 1; x += 1) {
    const edge = Math.min(x, w - 1 - x);
    const fade = w * 0.2;
    const mound =
      edge < fade
        ? Math.round((1 - edge / Math.max(1, fade)) * Math.max(0, top - 2))
        : 0;
    const jag = (hash(x, 11) % 5) * Math.max(1, Math.round(h * 0.05));
    let yTop = top - jag + mound;
    if (hash(x, 7) % 5 === 0) yTop -= Math.round(h * 0.1);
    yTop = Math.max(1, Math.min(h - 2, yTop));
    for (let y = yTop; y < h - 1; y += 1) {
      const n = hash(x, y);
      pix.px(
        x,
        y,
        n % 7 === 0
          ? palette.brickDark
          : n % 4 === 0
            ? palette.pebble
            : palette.wallLite,
      );
    }
  }
  crack(
    pix,
    Math.round(w * 0.22),
    Math.round(h * 0.4),
    Math.round(w * 0.55),
    Math.round(h * 0.75),
  );
  inkOutline(pix, palette.line);
  return pix;
}

export function archScrapHeight(facade: number): number {
  return Math.max(10, Math.round(facade * house.scrap));
}

export function archRemainsHeight(facade: number): number {
  return remainsHeight(facade, arch.remains);
}

export function drawArchRemains(src: Pix): Pix {
  return drawFacadeRemains(src, arch.remains);
}

/**
 * Трещины гуще к третьей стадии. Левый и правый столб, свод и перемычка.
 * Без дыр.
 */
export function applyArchScar(pix: Pix, stage: number): void {
  const w = pix.w;
  const h = pix.h;
  const leftX = Math.max(2, Math.round(w * 0.12));
  const rightX = Math.min(w - 3, Math.round(w * 0.88));
  const mid = Math.round(w * 0.5);
  const crown = Math.round(h * 0.1);
  crack(pix, leftX, Math.round(h * 0.26), leftX + 1, Math.round(h * 0.82));
  crack(pix, rightX, Math.round(h * 0.24), rightX - 1, Math.round(h * 0.84));
  crack(pix, mid, crown, mid, Math.round(h * 0.2));
  crack(pix, leftX + 1, Math.round(h * 0.42), mid - 2, Math.round(h * 0.52));
  crack(pix, rightX - 1, Math.round(h * 0.4), mid + 2, Math.round(h * 0.5));
  if (stage < 2) return;
  crack(
    pix,
    Math.round(w * 0.3),
    Math.round(h * 0.18),
    Math.round(w * 0.46),
    Math.round(h * 0.62),
  );
  crack(
    pix,
    Math.round(w * 0.56),
    Math.round(h * 0.16),
    Math.round(w * 0.7),
    Math.round(h * 0.6),
  );
  crack(pix, leftX + 2, crown + 2, rightX - 2, Math.round(h * 0.14));
  crack(
    pix,
    leftX + 2,
    Math.round(h * 0.52),
    Math.round(w * 0.38),
    Math.round(h * 0.72),
  );
  crack(
    pix,
    rightX - 2,
    Math.round(h * 0.5),
    Math.round(w * 0.62),
    Math.round(h * 0.74),
  );
  scratch(pix, leftX, Math.round(h * 0.48), 3, 4);
  scratch(pix, rightX, Math.round(h * 0.46), 3, 4);
  if (stage < 3) return;
  crack(
    pix,
    Math.round(w * 0.22),
    Math.round(h * 0.32),
    Math.round(w * 0.42),
    Math.round(h * 0.78),
  );
  crack(
    pix,
    Math.round(w * 0.6),
    Math.round(h * 0.3),
    Math.round(w * 0.78),
    Math.round(h * 0.76),
  );
  crack(pix, mid - 1, crown, mid + 1, Math.round(h * 0.28));
  crack(pix, leftX, Math.round(h * 0.58), mid, Math.round(h * 0.4));
  crack(pix, rightX, Math.round(h * 0.56), mid, Math.round(h * 0.38));
  crack(
    pix,
    Math.round(w * 0.34),
    Math.round(h * 0.12),
    Math.round(w * 0.66),
    Math.round(h * 0.1),
  );
  scratch(pix, leftX + 1, Math.round(h * 0.36), 3, 5);
  scratch(pix, rightX - 1, Math.round(h * 0.34), 3, 5);
  scratch(pix, mid, Math.round(h * 0.14), 5, 3);
  scratch(pix, Math.round(w * 0.5), Math.round(h * 0.62), 4, 5);
}

function crack(pix: Pix, x0: number, y0: number, x1: number, y1: number): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (steps < 1) return;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t + ((hash(i, x0) % 3) - 1));
    const y = Math.round(y0 + (y1 - y0) * t + ((hash(y0, i) % 3) - 1));
    if (!stone(pix, x, y)) continue;
    pix.px(x, y, palette.line);
    if (stone(pix, x + 1, y) && hash(x, y) % 2 === 0)
      pix.px(x + 1, y, palette.brickDark);
    if (stone(pix, x, y + 1) && hash(y, x) % 3 === 0)
      pix.px(x, y + 1, palette.joint);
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
      if (!stone(pix, x, y)) continue;
      const e = (dx * dx) / (rw * rw) + (dy * dy) / (rh * rh);
      if (e > 1) continue;
      pix.px(x, y, hash(x, y) % 2 === 0 ? palette.brickDark : palette.wallBand);
    }
  }
}

function stone(pix: Pix, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= pix.w || y >= pix.h) return false;
  return pix.data[(y * pix.w + x) * 4 + 3]! > 16;
}
