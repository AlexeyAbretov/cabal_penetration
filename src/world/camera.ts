/** Камера Г+. Все координаты результата относятся к кадру 640×360. */
export const frame11 = {
  width: 640,
  height: 360,
  horizon: 120,
  center: 320,
  left: 32,
  right: 608,
  hud: 36,
  person: 54,
} as const;

export function project(x: number, z: number) {
  const d = z <= 510 ? (204 * 460) / z : 184 * (510 / z) ** 0.55;
  const mix = Math.max(0, Math.min(1, (82 - d) / 22));
  const offset = d + mix * (100 * (d / 100) ** (0.45 / 0.55) - d);
  const scale = offset / 204;
  return { x: frame11.center + x * scale, y: frame11.horizon + offset, scale };
}

/** У прямой дороги X = ±220. Строка земли уже прошла проекцию. */
export function roadHalfWidth(offset: number): number {
  return (220 * offset) / 204;
}
