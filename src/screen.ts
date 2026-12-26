import { gameRuntime } from './runtime';
import { frame } from './constants';
import { cssViewportSize } from './mobile-landscape';

let pixel = 1;

const scaleKey = 'cabal-screen-scale';

/** Доля CSS на игровой пиксель, пока в настройках ничего не записано. */
const defaultScale = 1.2;

/** CSS на игровой пиксель: на компьютере 1, на стекле 1 или 1.2. */
export function screenPixel(): number {
  return pixel;
}

export function setScreenPixel(value: number): void {
  pixel = value === defaultScale ? defaultScale : 1;
}

/**
 * Выбор масштаба на плотном стекле: 1 или 1.2.
 * Пустая запись — 1.2, как раньше без настройки.
 */
export function screenScale(): number {
  try {
    const raw = localStorage.getItem(scaleKey);
    if (raw === '1') {
      return 1;
    }
    if (raw === '1.2') {
      return defaultScale;
    }
  } catch {
    // Приватный режим: остаётся 1.2, пока открыта вкладка.
  }
  return defaultScale;
}

export function setScreenScale(value: number): void {
  const next = value === 1 ? 1 : defaultScale;
  try {
    localStorage.setItem(scaleKey, next === 1 ? '1' : '1.2');
  } catch {
    // Приватный режим: кнопка работает, пока открыта вкладка.
  }
}

/**
 * Телефон с плотным стеклом не вмещает опорные 512×448 в один CSS-пиксель.
 * Тогда масштаб берётся из настройки. Иначе кадр как на компьютере.
 */
export function readScreenPixel(): number {
  if (gameRuntime().projectedVillage) {
    return 1;
  }
  return tightGlass() ? screenScale() : 1;
}

/** Настройка масштаба видна только там, где она меняет кадр. */
export function screenScaleOffered(): boolean {
  return tightGlass();
}

function tightGlass(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const dpr = window.devicePixelRatio || 1;
  if (!coarse || dpr < 2) {
    return false;
  }
  const { width: cssW, height: cssH } = cssViewportSize();
  if (cssW < 2 || cssH < 2) {
    return false;
  }
  const fit = Math.min(cssW / frame.width, cssH / frame.height);
  return fit < 1;
}
