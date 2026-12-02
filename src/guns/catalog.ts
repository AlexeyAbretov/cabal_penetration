import { type GunFace, type WeaponId } from './types';
import { Machinegun } from './machinegun';
import { Rifle } from './rifle';
import { Shotgun } from './shotgun';

/** Стволы по имени. Числа лежат на самих классах. */
export const guns: Record<WeaponId, GunFace> = {
  rifle: Rifle,
  machinegun: Machinegun,
  shotgun: Shotgun,
};
