import { house, palette, stair } from '../../constants';
import { drawFacadeRemains, remainsHeight } from './buildings';
import { hash, inkOutline, Pix } from './pix';
import { stampStairSheet } from './stairSheet';

/**
 * Каменный марш вдоль стены. Ступени сужаются к горизонту.
 * Стадии 1–3 — только трещины, без прозрачных дыр.
 */
export function paintStair(w: number, h: number, stage = 0): Pix {
  const pix = new Pix(w, h);
  const steps = Math.max(6, Math.round(h / 12));
  const rise = Math.max(2, Math.round((h - 4) / steps));
  const baseWall = Math.max(3, Math.round(w * 0.2));
  const treadSpan = w * 0.86;
  const railPts: [number, number][] = [];

  for (let i = 0; i < steps; i += 1) {
    const t = steps <= 1 ? 0 : i / (steps - 1);
    const yBot = h - 1 - Math.round(t * (h - rise - 2));
    const yTop = yBot - rise + 1;
    const innerX =
      w -
      2 -
      Math.round(t * Math.max(3, w * 0.14)) -
      Math.round((1 - t) * baseWall * 0.35);
    const faceW = Math.max(2, Math.round(baseWall * (1 - t * 0.55)));
    const treadW = Math.max(5, Math.round(treadSpan * (1 - t * 0.48)) - faceW);
    const x0 = innerX - treadW;
    const sh = yBot - yTop + 1;

    const body = i % 2 === 0 ? palette.pebble : palette.wallLite;
    pix.fill(x0, yTop, treadW, sh, body);
    pix.fill(x0, yTop, treadW, 1, palette.creamLite);
    pix.fill(x0, yBot, treadW, 1, palette.brickDark);

    const fw = Math.min(faceW, w - 1 - innerX);
    if (fw > 0) {
      pix.fill(innerX, yTop, fw, sh, palette.wall);
      pix.fill(innerX, yTop, 1, sh, palette.wallLite);
      if (fw > 2) {
        const seamY = yTop + Math.floor(sh / 2);
        pix.fill(innerX + 1, seamY, fw - 1, 1, palette.mortar);
      }
      pix.fill(w - 2, yTop, 1, sh, palette.wallBand);
    }

    const n = 3 + (hash(i, w) % 4);
    for (let s = 1; s < n; s += 1) {
      const lx = x0 + Math.round((treadW * s) / n);
      if (lx <= x0 || lx >= innerX) continue;
      pix.px(lx, yTop + 1, palette.wallBand);
      if (sh > 2) pix.px(lx, yBot - 1, palette.joint);
    }

    if (t < 0.2) {
      pix.fill(x0 - 1, yBot - 1, 2, 2, palette.dirtDark);
      pix.fill(w - 1, yBot - 1, 2, 2, palette.dirtDark);
    }

    railPts.push([x0, yTop]);
  }

  drawRail(pix, railPts);
  pix.fill(0, h - 2, w, 2, palette.brickDark);
  if (stage > 0) applyStairScar(pix, stage);
  inkOutline(pix, palette.line);
  return pix;
}

/** Лист PixelLab + трещины кодом, иначе запасная отрисовка. */
export function paintStairFrame(w: number, h: number, stage = 0): Pix {
  const fromSheet = stampStairSheet(w, h);
  if (fromSheet) {
    if (stage > 0) applyStairScar(fromSheet, stage);
    return fromSheet;
  }
  return paintStair(w, h, stage);
}

/** Низкая куча щебня после обрушения. */
export function paintStairScrap(w: number, h: number): Pix {
  const pix = new Pix(w, h);
  const top = Math.round(h * (1 - house.plinth));
  for (let x = 1; x < w - 1; x += 1) {
    const edge = Math.min(x, w - 1 - x);
    const fade = w * 0.16;
    const mound =
      edge < fade
        ? Math.round((1 - edge / Math.max(1, fade)) * Math.max(0, top - 2))
        : 0;
    const jag = (hash(x, 9) % 5) * Math.max(1, Math.round(h * 0.04));
    let yTop = top - jag + mound;
    if (hash(x, 3) % 6 === 0) yTop -= Math.round(h * 0.12);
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
    Math.round(w * 0.3),
    Math.round(h * 0.35),
    Math.round(w * 0.62),
    Math.round(h * 0.72),
  );
  inkOutline(pix, palette.line);
  return pix;
}

export function scrapHeight(facade: number): number {
  return Math.max(10, Math.round(facade * house.scrap));
}

export function stairRemainsHeight(facade: number): number {
  return remainsHeight(facade, stair.remains);
}

export function drawStairRemains(src: Pix): Pix {
  return drawFacadeRemains(src, stair.remains);
}

/** Трещины гуще к третьей стадии. Бока — открытый борт и стена. Без дыр. */
export function applyStairScar(pix: Pix, stage: number): void {
  const w = pix.w;
  const h = pix.h;
  const railX = Math.max(2, Math.round(w * 0.12));
  const wallX = Math.min(w - 3, Math.round(w * 0.88));
  crack(
    pix,
    Math.round(w * 0.22),
    Math.round(h * 0.28),
    Math.round(w * 0.48),
    Math.round(h * 0.62),
  );
  crack(pix, railX, Math.round(h * 0.38), railX + 2, Math.round(h * 0.72));
  crack(pix, wallX, Math.round(h * 0.32), wallX - 2, Math.round(h * 0.78));
  if (stage < 2) return;
  crack(
    pix,
    Math.round(w * 0.58),
    Math.round(h * 0.22),
    Math.round(w * 0.34),
    Math.round(h * 0.55),
  );
  crack(
    pix,
    Math.round(w * 0.14),
    Math.round(h * 0.48),
    Math.round(w * 0.4),
    Math.round(h * 0.82),
  );
  crack(pix, railX + 1, Math.round(h * 0.18), railX + 4, Math.round(h * 0.52));
  crack(pix, wallX - 1, Math.round(h * 0.2), wallX - 4, Math.round(h * 0.58));
  scratch(pix, railX, Math.round(h * 0.55), 3, 5);
  if (stage < 3) return;
  crack(
    pix,
    Math.round(w * 0.72),
    Math.round(h * 0.36),
    Math.round(w * 0.52),
    Math.round(h * 0.78),
  );
  crack(
    pix,
    Math.round(w * 0.38),
    Math.round(h * 0.12),
    Math.round(w * 0.56),
    Math.round(h * 0.42),
  );
  crack(pix, railX, Math.round(h * 0.62), railX + 3, Math.round(h * 0.9));
  crack(pix, wallX, Math.round(h * 0.48), wallX - 3, Math.round(h * 0.88));
  crack(
    pix,
    railX + 2,
    Math.round(h * 0.25),
    Math.round(w * 0.35),
    Math.round(h * 0.62),
  );
  crack(
    pix,
    wallX - 2,
    Math.round(h * 0.22),
    Math.round(w * 0.62),
    Math.round(h * 0.65),
  );
  scratch(pix, Math.round(w * 0.45), Math.round(h * 0.5), 4, 6);
  scratch(pix, wallX - 2, Math.round(h * 0.42), 3, 6);
  scratch(pix, railX + 1, Math.round(h * 0.44), 3, 5);
  scratch(pix, Math.round(w * 0.28), Math.round(h * 0.66), 5, 4);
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

/** Тёмные сколы на поверхности, без erase. */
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

/**
 * Перила по открытому краю: линия вдаль, столбики у каждой ступени.
 * Крайние точки идут от нижней широкой ступени к верхней узкой.
 */
function drawRail(pix: Pix, pts: readonly [number, number][]): void {
  if (pts.length < 2) return;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    railLine(pix, x0, y0, x1, y1);
  }
  for (let i = 0; i < pts.length; i += 1) {
    const [rx, ry] = pts[i]!;
    const postH = 2 + (hash(i, rx) % 2);
    for (let d = 0; d < postH; d += 1) {
      const y = ry - d;
      if (y < 0) break;
      pix.px(rx, y, palette.creamDark);
      if (rx > 0) pix.px(rx - 1, y, palette.brickDark);
    }
    pix.px(rx, ry, palette.creamLite);
  }
}

function railLine(
  pix: Pix,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (steps < 1) return;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    pix.px(x, y, palette.creamLite);
    if (y > 0) pix.px(x, y - 1, palette.cream);
    if (x > 0) pix.px(x - 1, y, palette.line);
  }
}
