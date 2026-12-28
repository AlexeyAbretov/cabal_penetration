import { frame11 } from './camera';

export type Detail = 1 | 1.5 | 2;

/** Единый масштаб вывода. Округление до пикселя только на границе буфера. */
export function windowFrame(width: number, height: number, detail: Detail) {
  const span = frame11.right - frame11.left;
  const narrow = width / span < height / frame11.height;
  const scale = narrow ? width / span : height / frame11.height;
  const w = narrow ? span : width / scale;
  const h = narrow ? height / scale : frame11.height;
  return {
    width: Math.round(w * detail),
    height: Math.round(h * detail),
    scale,
    visibleWidth: w,
    visibleHeight: h,
    left: frame11.center - w / 2,
    // Ступни остаются у верхнего края HUD при любой высоте окна.
    top: frame11.height - h,
  };
}

const key = 'cabal-range-detail';
let current: Detail | undefined;

export function rangeDetail(): Detail {
  if (current === undefined) {
    try {
      const raw = localStorage.getItem(key);
      current = raw === '1' ? 1 : raw === '1.5' ? 1.5 : 2;
    } catch {
      current = 2;
    }
  }
  return current;
}

export function cycleDetail(): void {
  const detail = rangeDetail();
  current = detail === 2 ? 1 : detail === 1 ? 1.5 : 2;
  try {
    localStorage.setItem(key, String(current));
  } catch {
    // Выбор остаётся в памяти вкладки.
  }
}
