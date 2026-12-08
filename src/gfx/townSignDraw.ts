import { townSign } from '../constants';
import { palette } from '../palette';
import { hash, Pix } from './pix';
import { signGlyph, signGlyphCols, signGlyphRows } from './townSignGlyph';

type Box = { x: number; y: number; w: number; h: number };

type Run = { ch: string; x: number };

export type SignHalf = { pix: Pix; x: number; y: number };

/** Доля ширины и высоты всего знака, куда пришлась пуля. */
export type SignHit = { u: number; v: number };

/**
 * Щит в пикселях этой глубины.
 * cell — сторона клетки литеры. Буква не сжимается ниже одной клетки.
 */
export function paintTownSign(
  text: string,
  strike: boolean,
  scale: number,
  stage: number,
  salt: number,
  hits: readonly SignHit[] = [],
  posts = 0,
): Pix {
  const cell = Math.max(1, Math.round(scale * (townSign.letter / 8)));
  const textBox = layout(text, cell);
  const cap = 7 * cell;
  const border = Math.max(1, Math.round(cap * 0.06));
  const padX = Math.max(cell * 2, Math.round(cap * 0.28));
  const padY = Math.max(cell * 2, Math.round(cap * 0.35));
  const boardW = textBox.w + padX * 2 + border * 2;
  const boardH = textBox.h + padY * 2 + border * 2;
  const post =
    posts > 0
      ? Math.max(boardH, Math.round(scale * posts))
      : Math.max(boardH, Math.round(boardH * 1.15));
  const rad = Math.max(1, Math.round(cap * 0.28));
  const pix = new Pix(boardW, boardH + post);
  const pipeR = boardH >= 16 || post >= 36 ? 2 : 1;
  const inset = Math.max(pipeR + 2, Math.round(boardW * 0.16));
  const kink = stage >= 3 ? 1 : 0;
  paintPipe(pix, inset, boardH - border * 2, pix.h - 1, pipeR, 0);
  paintPipe(
    pix,
    boardW - 1 - inset,
    boardH - border * 2,
    pix.h - 1,
    pipeR,
    kink,
  );
  const plate = paintPlate(pix, 0, 0, boardW, boardH, rad, border);
  const textX = plate.x + Math.round((plate.w - textBox.w) / 2);
  const textY = plate.y + Math.round((plate.h - textBox.h) / 2);
  for (const run of textBox.runs) {
    paintGlyph(pix, signGlyph(run.ch), textX + run.x, textY, cell);
  }
  if (strike) {
    const gap = Math.min(
      Math.round(cap * 1.15),
      Math.max(cell * 2, Math.round(plate.w * 0.1)),
    );
    paintStrike(pix, plate, gap, Math.max(2, Math.round(cap * 0.4)));
  }
  if (stage >= 4) {
    buckle(pix, boardW, border);
  }
  paintClamp(pix, inset, boardH, pipeR);
  paintClamp(pix, boardW - 1 - inset, boardH, pipeR);
  if (hits.length > 0) {
    paintHoles(pix, salt, cell, hits);
  }
  return pix;
}

/** Рваный вертикальный шов. Половинки уже обрезаны по краске. */
export function tearTownSign(src: Pix): {
  left: SignHalf;
  right: SignHalf;
} | null {
  const left = new Pix(src.w, src.h);
  const right = new Pix(src.w, src.h);
  const mid = src.w / 2;
  for (let y = 0; y < src.h; y += 1) {
    const cut = mid + ((hash(mid | 0, y) % 5) - 2);
    for (let x = 0; x < src.w; x += 1) {
      const i = (y * src.w + x) * 4;
      if (src.data[i + 3]! < 128) {
        continue;
      }
      const color =
        (src.data[i]! << 16) | (src.data[i + 1]! << 8) | src.data[i + 2]!;
      const edge = Math.abs(x - cut) <= 1;
      const ink = edge ? palette.joint : color;
      if (x <= cut) {
        left.px(x, y, ink);
      } else {
        right.px(x, y, ink);
      }
    }
  }
  const a = crop(left);
  const b = crop(right);
  if (!a || !b) {
    return null;
  }
  return { left: a, right: b };
}

function layout(
  text: string,
  cell: number,
): { runs: Run[]; w: number; h: number } {
  const runs: Run[] = [];
  let x = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? ' ';
    if (ch === ' ') {
      x += 4 * cell;
      continue;
    }
    runs.push({ ch, x });
    x += signGlyphCols * cell;
    const next = text[i + 1];
    if (next && next !== ' ') {
      x += cell;
    }
  }
  return { runs, w: Math.max(1, x), h: signGlyphRows * cell };
}

function paintGlyph(
  pix: Pix,
  rows: readonly string[],
  x: number,
  y: number,
  cell: number,
): void {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      if (row[rx] !== '#') {
        continue;
      }
      pix.fill(x + rx * cell, y + ry * cell, cell, cell, palette.black);
    }
  });
}

function paintPlate(
  pix: Pix,
  x: number,
  y: number,
  w: number,
  h: number,
  rad: number,
  border: number,
): Box {
  for (let yy = 0; yy < h; yy += 1) {
    for (let xx = 0; xx < w; xx += 1) {
      if (!insideRound(xx, yy, w, h, rad)) {
        continue;
      }
      const hole = insideRound(
        xx - border,
        yy - border,
        w - border * 2,
        h - border * 2,
        Math.max(0, rad - border),
      );
      pix.px(x + xx, y + yy, hole ? palette.signFace : palette.black);
    }
  }
  return {
    x: x + border,
    y: y + border,
    w: Math.max(1, w - border * 2),
    h: Math.max(1, h - border * 2),
  };
}

function insideRound(
  xx: number,
  yy: number,
  w: number,
  h: number,
  rad: number,
): boolean {
  if (w <= 0 || h <= 0) {
    return false;
  }
  if (xx < 0 || yy < 0 || xx >= w || yy >= h) {
    return false;
  }
  const r = Math.max(0, Math.min(rad, Math.floor(Math.min(w, h) / 2)));
  if (r <= 0) {
    return true;
  }
  const ax = xx < r ? r - xx : xx >= w - r ? xx - (w - 1 - r) : 0;
  const ay = yy < r ? r - yy : yy >= h - r ? yy - (h - 1 - r) : 0;
  if (ax === 0 || ay === 0) {
    return true;
  }
  return ax * ax + ay * ay <= r * r;
}

function paintPipe(
  pix: Pix,
  cx: number,
  y0: number,
  y1: number,
  radius: number,
  kink: number,
): void {
  const bend = y0 + Math.round((y1 - y0) * 0.45);
  for (let y = y0; y <= y1; y += 1) {
    const x = cx + (y > bend ? kink : 0);
    for (let dx = -radius; dx <= radius; dx += 1) {
      const edge = Math.abs(dx) === radius;
      const color = edge
        ? palette.joint
        : dx < 0
          ? palette.ironLite
          : dx > 0
            ? palette.pipeShade
            : palette.iron;
      pix.px(x + dx, y, color);
    }
  }
}

function paintClamp(pix: Pix, cx: number, y: number, radius: number): void {
  for (let row = 0; row < 2; row += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      pix.px(cx + dx, y + row, palette.joint);
    }
  }
}

function paintHoles(
  pix: Pix,
  salt: number,
  cell: number,
  hits: readonly SignHit[],
): void {
  hits.forEach((hit, i) => {
    punch(pix, hit.u * pix.w, hit.v * pix.h, cell, salt + i);
  });
}

/** Пулевое отверстие: скол, тёмная кромка, дырка насквозь. */
function punch(
  pix: Pix,
  cx: number,
  cy: number,
  cell: number,
  salt: number,
): void {
  const wobble = (hash(salt, 3) % 3) * 0.12;
  const rx = (2.45 + wobble) * cell;
  const ry = (2.15 + wobble) * cell;
  oval(cx, cy, rx, ry, (x, y) => {
    const next = chipOf(read(pix, x, y));
    if (next === null) {
      return;
    }
    pix.px(x, y, next);
  });
  oval(cx, cy, rx * 0.68, ry * 0.68, (x, y) => {
    if (read(pix, x, y) === null) {
      return;
    }
    pix.px(x, y, palette.line);
  });
  const gx = Math.round(cx - rx * 0.72);
  const gy = Math.round(cy - ry * 0.72);
  const rim = read(pix, gx, gy);
  const burr =
    rim === palette.line || rim === palette.signShade || rim === palette.iron;
  if (burr) {
    pix.px(gx, gy, palette.ironLite);
  }
  const hx = Math.max(1.05, rx * 0.4);
  const hy = Math.max(0.95, ry * 0.4);
  oval(cx, cy, hx, hy, (x, y) => {
    if (read(pix, x, y) === null) {
      return;
    }
    pix.erase(x, y);
  });
}

function chipOf(color: number | null): number | null {
  if (color === palette.signFace) {
    return palette.signShade;
  }
  if (color === palette.black || color === palette.signShade) {
    return palette.iron;
  }
  if (color === palette.signRed || color === palette.blood) {
    return palette.blood;
  }
  return null;
}

function oval(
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
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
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

/** Черта конца пункта: сверху слева вниз направо, поверх букв. */
function paintStrike(pix: Pix, plate: Box, inset: number, thick: number): void {
  const x0 = plate.x + inset;
  const y0 = plate.y;
  const x1 = plate.x + plate.w - 1 - inset;
  const y1 = plate.y + plate.h - 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const right = plate.x + plate.w;
  const bottom = plate.y + plate.h;
  for (let y = plate.y; y < bottom; y += 1) {
    for (let x = plate.x; x < right; x += 1) {
      const px = x - x0;
      const py = y - y0;
      const along = (px * dx + py * dy) / len;
      if (along < 0 || along > len) {
        continue;
      }
      const dist = Math.abs(px * dy - py * dx) / len;
      if (dist > thick / 2) {
        continue;
      }
      const now = read(pix, x, y);
      if (now === palette.iron || now === palette.signShade) {
        continue;
      }
      pix.px(x, y, palette.signRed);
    }
  }
}

function buckle(pix: Pix, boardW: number, border: number): void {
  const x0 = Math.round(boardW * 0.7);
  const x1 = Math.min(
    boardW - border - 1,
    x0 + Math.max(4, Math.round(boardW * 0.08)),
  );
  for (let x = x0; x <= x1; x += 1) {
    if (read(pix, x, border) !== palette.black) {
      continue;
    }
    pix.px(x, 0, palette.signFace);
    pix.px(x, border, palette.black);
  }
}

function read(pix: Pix, x: number, y: number): number | null {
  const xi = x | 0;
  const yi = y | 0;
  if (xi < 0 || yi < 0 || xi >= pix.w || yi >= pix.h) {
    return null;
  }
  const i = (yi * pix.w + xi) * 4;
  if (pix.data[i + 3]! < 128) {
    return null;
  }
  return (pix.data[i]! << 16) | (pix.data[i + 1]! << 8) | pix.data[i + 2]!;
}

function crop(src: Pix): SignHalf | null {
  const { w, h, data } = src;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      if (data[(row + x) * 4 + 3]! < 128) {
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
  const pw = maxX - minX + 1;
  const ph = maxY - minY + 1;
  const pix = new Pix(pw, ph);
  for (let y = 0; y < ph; y += 1) {
    const from = ((y + minY) * w + minX) * 4;
    pix.data.set(data.subarray(from, from + pw * 4), y * pw * 4);
  }
  return { pix, x: minX, y: minY };
}
