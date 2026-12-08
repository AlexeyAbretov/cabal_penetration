import Phaser from 'phaser';

/**
 * Круг по строкам на Graphics.
 * `in` — внутрь: ceil слева, floor справа, ширина с краями.
 * `out` — наружу: floor слева, ceil справа, ширина без лишнего пикселя.
 */
export function fillDisc(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  r: number,
  color: number,
  alpha: number,
  minR = 1.5,
  edge: 'in' | 'out' = 'in',
): void {
  if (r < minR) {
    return;
  }
  const r2 = r * r;
  const y0 = Math.floor(cy - r);
  const y1 = Math.ceil(cy + r);
  gfx.fillStyle(color, alpha);
  for (let y = y0; y <= y1; y += 1) {
    const dy = y + 0.5 - cy;
    const span = r2 - dy * dy;
    if (edge === 'in' && span <= 0) {
      continue;
    }
    const half = Math.sqrt(Math.max(0, span));
    const x0 = edge === 'in' ? Math.ceil(cx - half) : Math.floor(cx - half);
    const x1 = edge === 'in' ? Math.floor(cx + half) : Math.ceil(cx + half);
    if (edge === 'in' ? x1 >= x0 : x1 > x0) {
      const width = edge === 'in' ? x1 - x0 + 1 : x1 - x0;
      gfx.fillRect(x0, y, width, 1);
    }
  }
}
