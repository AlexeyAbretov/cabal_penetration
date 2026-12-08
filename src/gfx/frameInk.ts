export type FrameInk = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

/**
 * Непрозрачный прямоугольник кадра.
 * `stride` — ширина листа в пикселях, `origin` — левый край клетки.
 */
export function frameInk(
  data: Uint8ClampedArray,
  fw: number,
  fh: number,
  stride: number,
  origin: number,
): FrameInk | null {
  let x0 = fw;
  let y0 = fh;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < fh; y += 1) {
    for (let x = 0; x < fw; x += 1) {
      const i = (y * stride + origin + x) * 4;
      if ((data[i + 3] ?? 0) < 16) {
        continue;
      }
      if (x < x0) {
        x0 = x;
      }
      if (y < y0) {
        y0 = y;
      }
      if (x > x1) {
        x1 = x;
      }
      if (y > y1) {
        y1 = y;
      }
    }
  }
  if (x1 < 0) {
    return null;
  }
  return { x0, y0, x1, y1 };
}
