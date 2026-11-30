import type { Picture } from '../../campaign/picture';
import { palette } from '../../constants';
import { autoBaseline } from '../../guns/baseline';
import { guns, type WeaponId } from '../../guns';
import type { GunFace } from '../../guns/types';

/** Крест на экране: геометрия и цвет треугольников. */
export type AimStyle = Pick<GunFace, 'reach' | 'reachY' | 'gap' | 'mark'>;

/** До первого setStyle от сцены. Не из каталога стволов. */
export const defaultAimStyle: AimStyle = {
  reach: autoBaseline.reach,
  reachY: autoBaseline.reachY,
  gap: autoBaseline.gap,
  mark: palette.enemyLane,
};

/** Вид креста у ствола в руках. */
export function aimStyleForWeapon(weapon: WeaponId): AimStyle {
  const { reach, reachY, gap, mark } = guns[weapon];
  return { reach, reachY, gap, mark };
}

/**
 * Точка прицела и картинка могут подменить вид. Пока — только ствол.
 */
export function resolveAimStyle(
  _x: number,
  _y: number,
  weapon: WeaponId,
  _picture: Picture,
): AimStyle {
  return aimStyleForWeapon(weapon);
}
