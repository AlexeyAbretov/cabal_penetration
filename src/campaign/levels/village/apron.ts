import { palette } from '../../../constants';
import type { Ground } from '../../ground';
import { belowHorizon, type Rect } from '../../../layout';
import { disc, hash, lerpColor, Pix, stamp } from '../../../scenes/play/pix';
import { fillSky, grassTone, paintMountains } from './earth';

/**
 * Земля 1-4. Площадка уже под ногами: серый бетон до рамки.
 * У горизонта полоса газона, на ней здания заднего плана.
 * Горы и небо те же, что у деревни. Техники, жёлтых ящиков
 * и защитной стены на этом слое нет.
 */
export function apronGround(): Ground {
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
    const sky = fillSky(w, skyH);
    paintMountains(sky, skyH, 1.2);
    stamp(pix, sky, 0, 0);
  }
  if (fieldH > 0) {
    stamp(pix, paintField(w, fieldH), 0, skyH);
  }
  if (skyH > 0 && fieldH > 0) {
    paintSkyline(pix, skyH, fieldH);
  }
  return pix;
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  const pix = new Pix(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      pix.px(x, y, apronTone(x, fieldH + y));
    }
  }
  return pix;
}

function paintField(w: number, h: number): Pix {
  const pix = new Pix(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      pix.px(x, y, fieldTone(x, y, w, h).tone);
    }
  }
  return pix;
}

/** Газон только у горизонта. Дальше по глубине — бетон площадки. */
function grassReach(w: number, h: number): number {
  const field: Rect = { x: 0, y: 0, width: w, height: h };
  const raw = Math.round(belowHorizon(0.14, field));
  return Math.max(6, Math.min(h, raw));
}

function fieldTone(
  x: number,
  y: number,
  w: number,
  h: number,
): { tone: number; dirt: boolean } {
  const reach = grassReach(w, h);
  const blend = Math.min(5, Math.max(1, Math.floor(reach / 4)));
  if (y >= reach) {
    return { tone: apronTone(x, y), dirt: true };
  }
  if (y >= reach - blend) {
    const t = (y - (reach - blend) + 1) / (blend + 1);
    return {
      tone: lerpColor(grassTone(x, y), apronTone(x, y), t),
      dirt: false,
    };
  }
  return { tone: grassTone(x, y), dirt: false };
}

/** Светлый бетон. Крапинки, как у газона: без швов плит. */
function apronTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 53 === 0) {
    return palette.wall;
  }
  if (n % 37 === 0) {
    return palette.pebble;
  }
  if (n % 29 === 0) {
    return palette.cream;
  }
  if (n % 17 === 0) {
    return palette.wallLite;
  }
  return palette.ironLite;
}

const hangarX = 0.11;
const barrackX = 0.3;
const hangarUnits = 44;
const barrackUnits = 28;

function apronScale(w: number, skyH: number): number {
  const bySky = Math.max(1, Math.round(skyH / 76));
  const between = Math.abs(barrackX - hangarX) * w;
  const need = (hangarUnits + barrackUnits) / 2 + 4;
  const byWidth = Math.max(1, Math.floor(between / need));
  return Math.max(1, Math.min(5, bySky, byWidth));
}

/**
 * Ангар, казарма, дальний корпус, вышка и ряд сараев.
 * Кусты ближе: закрывают подошву, не крыши.
 */
function paintSkyline(pix: Pix, skyH: number, fieldH: number): void {
  const w = pix.w;
  const reach = grassReach(w, fieldH);
  const sole = skyH + Math.round(reach * 0.55);
  const far = skyH + Math.max(2, Math.round(reach * 0.22));
  const s = apronScale(w, skyH);
  const bushSole = skyH + reach - 1;
  distantBlock(pix, Math.round(w * 0.5), far, s);
  greenHangar(pix, Math.round(w * hangarX), sole, s);
  barracks(pix, Math.round(w * barrackX), sole, s);
  const towerCx = Math.round(w * 0.66);
  beigeTower(pix, towerCx, sole, s);
  const shedFrom = Math.max(Math.round(w * 0.74), towerCx + 8 * s);
  shedRow(pix, shedFrom, w - s, sole, s);
  bush(pix, Math.round(w * 0.21), bushSole, s, 0.85);
  bush(pix, Math.round(w * 0.4), bushSole, s, 1.3);
  bush(pix, Math.round(w * 0.45), bushSole, s, 0.9);
  bush(pix, Math.round(w * 0.58), bushSole, s, 1.15);
}

function groundAt(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
): { tone: number; dirt: boolean } {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (yi >= track.y) {
    const gy = field.height + (yi - track.y);
    const tx = xi - track.x;
    return { tone: apronTone(tx, gy), dirt: true };
  }
  const gy = yi - field.y;
  const tx = xi - field.x;
  if (gy < 0) {
    return { tone: palette.grass, dirt: false };
  }
  return fieldTone(tx, gy, field.width, field.height);
}

function greenHangar(pix: Pix, cx: number, sole: number, s: number): void {
  const width = hangarUnits * s;
  const wallH = 12 * s;
  const left = cx - Math.floor(width / 2);
  const wallTop = sole - wallH;
  pix.fill(left, wallTop, width, wallH, palette.creamLite);
  pix.fill(left, sole - 2 * s, width, 2 * s, palette.creamDark);
  pix.fill(left, wallTop, s, wallH, palette.cream);
  pix.fill(left + width - s, wallTop, s, wallH, palette.creamDark);
  const doorW = 14 * s;
  const doorH = 8 * s;
  const doorX = cx - Math.floor(doorW / 2);
  pix.fill(doorX, sole - doorH, doorW, doorH, palette.glass);
  pix.fill(doorX, sole - doorH, s, doorH, palette.steelDark);
  pix.fill(doorX + doorW - s, sole - doorH, s, doorH, palette.steelDark);
  const win = 3 * s;
  pix.fill(left + 3 * s, wallTop + 3 * s, win, win, palette.glass);
  pix.fill(
    left + width - 3 * s - win,
    wallTop + 3 * s,
    win,
    win,
    palette.glass,
  );
  gable(
    pix,
    left - s,
    wallTop,
    width + 2 * s,
    7 * s,
    palette.grassDark,
    palette.grass,
    palette.grassLite,
  );
  pix.fill(left - s, wallTop, width + 2 * s, s, palette.leafDark);
  pix.fill(left + s, sole, width - 2 * s, 1, palette.grassDeep);
}

function barracks(pix: Pix, cx: number, sole: number, s: number): void {
  const width = barrackUnits * s;
  const height = 40 * s;
  const left = cx - Math.floor(width / 2);
  const top = sole - height;
  pix.fill(left, top, width, height, palette.cream);
  pix.fill(left, top, width, 2 * s, palette.creamDark);
  pix.fill(left, sole - 2 * s, width, 2 * s, palette.creamDark);
  pix.fill(left, top, s, height, palette.creamLite);
  pix.fill(left + width - s, top, s, height, palette.creamDark);
  const floors = 5;
  const cols = 4;
  const padX = 2 * s;
  const padTop = 4 * s;
  const padBot = 3 * s;
  const cellH = Math.floor((height - padTop - padBot) / floors);
  const cellW = Math.floor((width - padX * 2) / cols);
  const winW = Math.max(1, cellW - s);
  const winH = Math.max(1, cellH - s);
  for (let row = 0; row < floors; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = left + padX + col * cellW + Math.floor((cellW - winW) / 2);
      const y = top + padTop + row * cellH + Math.floor((cellH - winH) / 2);
      pix.fill(x, y, winW, winH, palette.steelDark);
      if (winH > 1) {
        pix.fill(x, y, winW, 1, palette.steelLite);
      }
    }
  }
  pix.fill(left + s, sole, width - 2 * s, 1, palette.grassDeep);
}

/** Дальний низкий корпус между кустами. Подошва выше, он мельче. */
function distantBlock(pix: Pix, cx: number, sole: number, s: number): void {
  const width = 16 * s;
  const height = 10 * s;
  const left = cx - Math.floor(width / 2);
  const top = sole - height;
  pix.fill(left, top, width, height, palette.creamLite);
  pix.fill(left, top, width, s, palette.creamDark);
  pix.fill(left + width - s, top, s, height, palette.creamDark);
  pix.fill(left + 2 * s, top + 3 * s, 3 * s, 2 * s, palette.glass);
  pix.fill(left + width - 5 * s, top + 3 * s, 3 * s, 2 * s, palette.glass);
}

function beigeTower(pix: Pix, cx: number, sole: number, s: number): void {
  const shaftW = 6 * s;
  const shaftH = 30 * s;
  const headW = 10 * s;
  const headH = 8 * s;
  const baseW = 10 * s;
  const baseH = 3 * s;
  const merlonH = 3 * s;
  const left = cx - Math.floor(shaftW / 2);
  const headLeft = cx - Math.floor(headW / 2);
  pix.fill(
    cx - Math.floor(baseW / 2),
    sole - baseH,
    baseW,
    baseH,
    palette.creamDark,
  );
  const shaftTop = sole - baseH - shaftH;
  pix.fill(left, shaftTop, shaftW, shaftH, palette.cream);
  pix.fill(left + shaftW - s, shaftTop, s, shaftH, palette.creamDark);
  const headTop = shaftTop - headH;
  pix.fill(headLeft, headTop, headW, headH, palette.cream);
  pix.fill(headLeft, headTop, headW, s, palette.creamDark);
  pix.fill(headLeft + headW - s, headTop, s, headH, palette.creamDark);
  const winH = Math.max(2, 2 * s);
  const winY = headTop + 2 * s;
  const slotW = Math.max(1, s);
  const slots = 3;
  const inner = headW - 2 * s;
  const step = Math.max(slotW, Math.floor(inner / slots));
  for (let i = 0; i < slots; i += 1) {
    const x = headLeft + s + i * step;
    if (x + slotW > headLeft + headW - s) {
      break;
    }
    pix.fill(x, winY, slotW, winH, palette.glass);
  }
  const merlons = 4;
  const mStep = Math.floor(headW / merlons);
  const merlonW = Math.max(1, mStep - s);
  for (let i = 0; i < merlons; i += 1) {
    pix.fill(
      headLeft + i * mStep,
      headTop - merlonH,
      merlonW,
      merlonH,
      palette.creamLite,
    );
  }
  pix.fill(headLeft, sole, headW, 1, palette.grassDeep);
}

function shedRow(
  pix: Pix,
  x0: number,
  x1: number,
  sole: number,
  s: number,
): void {
  const width = 12 * s;
  const gap = Math.max(1, s);
  if (width < 4 || x1 - x0 < width) {
    return;
  }
  let x = x0;
  let i = 0;
  while (x + width <= x1 && i < 24) {
    shed(pix, x, sole, s, i);
    x += width + gap;
    i += 1;
  }
}

function shed(
  pix: Pix,
  left: number,
  sole: number,
  s: number,
  i: number,
): void {
  const width = 12 * s;
  const wallH = 8 * s;
  const top = sole - wallH;
  const wall = i % 2 === 0 ? palette.creamLite : palette.cream;
  pix.fill(left, top, width, wallH, wall);
  pix.fill(left, sole - s, width, s, palette.creamDark);
  const doorW = Math.max(2, 3 * s);
  const doorX = left + Math.floor((width - doorW) / 2);
  pix.fill(doorX, sole - 5 * s, doorW, 5 * s, palette.glass);
  gable(
    pix,
    left,
    top,
    width,
    5 * s,
    palette.wall,
    palette.cream,
    palette.creamLite,
  );
  pix.fill(left, sole, width, 1, palette.grassDeep);
}

function bush(
  pix: Pix,
  cx: number,
  sole: number,
  s: number,
  fat: number,
): void {
  const rx = Math.max(2, Math.round(6 * s * fat));
  const ry = Math.max(2, Math.round(3.5 * s * fat));
  const cy = sole - ry;
  disc(pix, cx, cy, rx, ry, palette.leaf);
  disc(
    pix,
    cx - Math.round(rx * 0.35),
    cy - Math.round(ry * 0.3),
    Math.max(1, Math.round(rx * 0.5)),
    Math.max(1, Math.round(ry * 0.65)),
    palette.grass,
  );
  disc(
    pix,
    cx + Math.round(rx * 0.28),
    cy + Math.round(ry * 0.1),
    Math.max(1, Math.round(rx * 0.38)),
    Math.max(1, Math.round(ry * 0.4)),
    palette.leafDark,
  );
}

function gable(
  pix: Pix,
  left: number,
  eave: number,
  width: number,
  rise: number,
  shade: number,
  lite: number,
  ridge: number,
): void {
  if (width < 2 || rise < 1) {
    return;
  }
  const mid = (width - 1) / 2;
  for (let x = 0; x < width; x += 1) {
    const dist = Math.abs(x - mid) / mid;
    const colH = Math.max(1, Math.round(rise * (1 - dist)));
    const y = eave - colH;
    pix.fill(left + x, y, 1, colH, x <= mid ? lite : shade);
    pix.px(left + x, y, ridge);
  }
}
