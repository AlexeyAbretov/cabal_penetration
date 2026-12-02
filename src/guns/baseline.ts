/**
 * Базовый автомат: пауза очереди и квадратный крест на кадре 512.
 * Пулемёт делит крест и вспышку; дробовик — кратность паузы.
 */
export const autoBaseline = {
  intervalMs: 200,
  muzzleFlashMs: 36,
  reach: 8,
  reachY: 8,
  gap: 2,
} as const;
