/**
 * Босс дока. Ход — девять кадров 256×112, три на три.
 * Нос на листе слева. Красные метки стволов лежат на truck.png,
 * в ролик они не входят: это тот же первый кадр без точек.
 */
export const truckDrive = {
  key: 'truck-drive',
  url: 'assets/enemies/truck/animation/truck-drive.png',
  frameWidth: 256,
  frameHeight: 112,
  frames: 9,
} as const;

/** Обломки того же борта и той же клетки. Нос слева. */
export const truckWreck = {
  key: 'truck-wreck',
  url: 'assets/enemies/truck/truck-wreck.png',
  frameWidth: 256,
  frameHeight: 112,
} as const;
