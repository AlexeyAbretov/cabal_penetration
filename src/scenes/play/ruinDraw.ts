import { palette } from '../../constants';
import { drawBuilding } from './buildings';
import { hash, inkOutline, Pix } from './pix';

/**
 * Прежний фасад руины на весь прямоугольник стены.
 * Квадраты — нарезка этого рисунка, не отдельные кирпичи со швом.
 */
export function paintRuinFacade(cols: number, rows: number, cell: number): Pix {
  const pix = drawBuilding('ruin', cols * cell, rows * cell);
  if (pix) {
    return pix;
  }
  return new Pix(cols * cell, rows * cell);
}

/** Квадрат фасада. `x` и `y` — левый верхний угол в пикселях рисунка. */
export function sliceRuin(src: Pix, x: number, y: number, cell: number): Pix {
  const out = new Pix(cell, cell);
  const row = src.w * 4;
  const span = cell * 4;
  for (let yy = 0; yy < cell; yy += 1) {
    const from = (y + yy) * row + x * 4;
    out.data.set(src.data.subarray(from, from + span), yy * span);
  }
  return out;
}

/**
 * Куча на подошве снесённого столбца. Низкая, как остаток стены:
 * несколько кирпичей, не целый квадрат.
 */
export function paintRuinStub(w: number, h: number, variant: number): Pix {
  const pix = new Pix(w, h);
  const rows =
    variant === 0
      ? [
          [0.02, 0.36, 0.7],
          [0.32, 0.36, 1],
          [0.64, 0.34, 0.78],
        ]
      : [
          [0.0, 0.32, 1],
          [0.28, 0.4, 0.74],
          [0.64, 0.32, 0.86],
        ];
  for (const [fx, fw, fh] of rows) {
    const bw = Math.max(3, Math.round((fw ?? 0) * w));
    const bh = Math.max(3, Math.round((fh ?? 0) * (h - 2)));
    const x = Math.min(w - bw - 1, Math.max(1, Math.round((fx ?? 0) * w)));
    const y = h - 2 - bh;
    layBrick(pix, x, y, bw, bh, variant);
  }
  inkOutline(pix, palette.line);
  return pix;
}

/** Кирпич кучи: светлый левый край, тёмный низ, скол сверху справа. */
function layBrick(
  pix: Pix,
  x: number,
  y: number,
  w: number,
  h: number,
  chip: number,
): void {
  const nick = chip === 0 ? 0 : Math.max(1, Math.round(Math.min(w, h) * 0.28));
  for (let yy = 0; yy < h; yy += 1) {
    for (let xx = 0; xx < w; xx += 1) {
      if (nick > 0 && xx >= w - nick && yy < nick) {
        continue;
      }
      let color: number = palette.brick;
      if (yy === 0) {
        color = palette.mortar;
      } else if (yy === h - 1) {
        color = palette.brickDark;
      } else if (xx <= 1) {
        color = palette.brickLite;
      } else if (h >= 4 && yy === Math.floor(h / 2)) {
        color = hash(x + xx, y + yy) % 2 === 0 ? palette.mortar : palette.brick;
      } else if (hash(x + xx, y + yy) % 4 === 0) {
        color = palette.brickDark;
      }
      pix.px(x + xx, y + yy, color);
    }
  }
}
