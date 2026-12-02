import { palette } from '../palette';
import { hash, Pix } from './pix';

/**
 * Купол с устьем. 0 — целый. 1–3 — трещины и проломы.
 * Под не трогается.
 */
export function paintKilnDome(r: number, stage: number): Pix {
  const w = r * 2 + 1;
  const h = r + 3;
  const pix = new Pix(w, h);
  const cx = r;
  for (let y = -r; y <= 2; y += 1) {
    const span = y < 0 ? Math.sqrt(Math.max(0, r * r - y * y)) : r * 0.92;
    const row = Math.floor((y + r) / 4);
    for (let x = Math.round(-span); x <= Math.round(span); x += 1) {
      const edge = Math.abs(x) >= span - 1.2;
      const gap = (x + row * 3) % 6 === 0;
      let color: number = row % 2 === 0 ? palette.brick : palette.brickLite;
      if (edge || gap || y >= 0) {
        color = palette.brickDark;
      }
      if (y === -r + row * 4) {
        color = palette.mortar;
      }
      pix.px(cx + x, y + r, color);
    }
  }
  const mouthW = Math.round(r * 0.34);
  const mouthH = Math.round(r * 0.42);
  const mouthBase = r - Math.round(r * 0.08);
  for (let y = -mouthH; y <= 0; y += 1) {
    const span = mouthW * Math.sqrt(Math.max(0, 1 - (y / mouthH) ** 2));
    for (let x = Math.round(-span); x <= Math.round(span); x += 1) {
      pix.px(
        cx + x,
        mouthBase + y,
        y < -mouthH + 2 ? palette.brickDark : palette.line,
      );
    }
  }
  if (stage > 0) {
    kilnScar(pix, stage);
  }
  return pix;
}

/** Лом на месте печи. Низ прямой, выше рваная куча кирпича. */
export function paintKilnRubble(w: number, h: number): Pix {
  const pix = new Pix(w, h);
  const course = Math.max(3, Math.round(h / 3));
  const brickW = Math.max(4, Math.round(w / 8));
  for (let x = 0; x < w; x += 1) {
    const edge = Math.min(x, w - 1 - x);
    const fade = w * 0.14;
    const taper =
      edge < fade ? Math.round((1 - edge / Math.max(1, fade)) * h * 0.55) : 0;
    const jag = hash(x, 4) % Math.max(2, Math.round(h * 0.4));
    const top = Math.max(0, Math.min(h - 2, taper + jag));
    for (let y = top; y < h; y += 1) {
      const row = Math.floor((y - top) / course);
      const shift = row % 2 === 0 ? 0 : Math.floor(brickW / 2);
      const seam = (x + shift) % brickW === 0 || (y - top) % course === 0;
      if (seam && y < h - 1) {
        pix.px(x, y, palette.mortar);
        continue;
      }
      const n = hash(x, y);
      pix.px(
        x,
        y,
        n % 6 === 0
          ? palette.brickDark
          : n % 5 === 0
            ? palette.brickLite
            : palette.brick,
      );
    }
  }
  return pix;
}

function kilnScar(pix: Pix, stage: number): void {
  const w = pix.w;
  const h = pix.h;
  crack(
    pix,
    Math.round(w * 0.22),
    Math.round(h * 0.28),
    Math.round(w * 0.42),
    Math.round(h * 0.55),
  );
  if (stage < 2) {
    return;
  }
  crack(
    pix,
    Math.round(w * 0.74),
    Math.round(h * 0.3),
    Math.round(w * 0.56),
    Math.round(h * 0.52),
  );
  gouge(pix, w * 0.3, h * 0.4, Math.max(2, w * 0.06), Math.max(2, h * 0.05));
  if (stage < 3) {
    return;
  }
  gouge(pix, w * 0.66, h * 0.34, Math.max(3, w * 0.08), Math.max(2, h * 0.06));
}

function crack(pix: Pix, x0: number, y0: number, x1: number, y1: number): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (steps < 1) {
    return;
  }
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t + ((hash(i, x0) % 3) - 1));
    const y = Math.round(y0 + (y1 - y0) * t + ((hash(y0, i) % 3) - 1));
    if (!brickAt(pix, x, y)) {
      continue;
    }
    pix.px(x, y, palette.line);
    if (brickAt(pix, x + 1, y) && hash(x, y) % 2 === 0) {
      pix.px(x + 1, y, palette.brickDark);
    }
  }
}

function gouge(pix: Pix, cx: number, cy: number, rx: number, ry: number): void {
  if (!brickAt(pix, Math.round(cx), Math.round(cy))) {
    return;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const e = (dx * dx) / rx2 + (dy * dy) / ry2;
      if (e > 1 || !brickAt(pix, x, y)) {
        continue;
      }
      if (e > 0.72 && hash(x, y) % 3 === 0) {
        continue;
      }
      pix.erase(x, y);
    }
  }
}

function brickAt(pix: Pix, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= pix.w || y >= pix.h || y >= pix.h - 4) {
    return false;
  }
  const i = (y * pix.w + x) * 4;
  if (pix.data[i + 3]! < 16) {
    return false;
  }
  const color =
    (pix.data[i]! << 16) | (pix.data[i + 1]! << 8) | pix.data[i + 2]!;
  return color !== palette.line;
}
