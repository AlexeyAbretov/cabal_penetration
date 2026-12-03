import { palette } from '../palette';
import type { Pix } from './pix';

/** Литера 5×5: прописные KEEP OUT, как на щите ворот NES. */
const glyphRows = 5;
const glyphCols = 5;
const label = 'KEEP OUT';

const glyphs: Record<string, readonly string[]> = {
  K: ['#   #', '#  # ', '##   ', '#  # ', '#   #'],
  E: ['#####', '#    ', '#### ', '#    ', '#####'],
  P: ['#### ', '#   #', '#### ', '#    ', '#    '],
  O: [' ### ', '#   #', '#   #', '#   #', ' ### '],
  U: ['#   #', '#   #', '#   #', '#   #', ' ### '],
  T: ['#####', '  #  ', '  #  ', '  #  ', '  #  '],
};

const fallback = [' ### ', '#   #', '#   #', '#   #', ' ### '];

export function paintKeepOutSign(
  pix: Pix,
  mid: number,
  top: number,
  signW: number,
  signH: number,
): void {
  const x0 = mid - Math.floor(signW / 2);
  pix.fill(x0, top, signW, signH, palette.signFace);
  pix.fill(x0, top, signW, 1, palette.signShade);
  pix.fill(x0, top + signH - 1, signW, 1, palette.signShade);
  pix.fill(x0, top, 1, signH, palette.signShade);
  pix.fill(x0 + signW - 1, top, 1, signH, palette.signShade);
  const frame = Math.min(2, Math.max(1, Math.floor(signH / 6)));
  pix.fill(x0 + 1, top + 1, signW - 2, frame, palette.signRed);

  const cell = Math.max(1, Math.min(2, Math.floor((signH - 2) / glyphRows)));
  const textH = glyphRows * cell;
  const textY = top + Math.floor((signH - textH) / 2);
  const ink = palette.line;
  let cursor = 0;
  const runs: { ch: string; x: number }[] = [];
  for (let i = 0; i < label.length; i += 1) {
    const ch = label[i]!;
    if (ch === ' ') {
      cursor += 3 * cell;
      continue;
    }
    runs.push({ ch, x: cursor });
    cursor += glyphCols * cell;
    const next = label[i + 1];
    if (next && next !== ' ') {
      cursor += cell;
    }
  }
  const textX = mid - Math.floor(cursor / 2);
  for (const run of runs) {
    paintGlyph(
      pix,
      glyphs[run.ch] ?? fallback,
      textX + run.x,
      textY,
      cell,
      ink,
    );
  }
}

function paintGlyph(
  pix: Pix,
  rows: readonly string[],
  x: number,
  y: number,
  cell: number,
  color: number,
): void {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx += 1) {
      if (row[rx] !== '#') {
        continue;
      }
      pix.fill(x + rx * cell, y + ry * cell, cell, cell, color);
    }
  });
}
