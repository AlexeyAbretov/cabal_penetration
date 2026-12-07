/**
 * Записи выстрела: пуск ракеты, снаряд танка, пуля пехоты и БТР, разрыв.
 */
import Phaser from 'phaser';
import { mgShot, rocketHit, rocketShot, tankShot } from '../constants';
import { effectLoudness } from '../soundVolume';

/** Один пуск — одна запись. Две ракеты подряд звучат вместе. */
export function playRocketShot(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(rocketShot.key)) {
    return;
  }
  scene.sound.play(rocketShot.key, {
    volume: effectLoudness(rocketShot.key, rocketShot.volume),
  });
}

/** Один выстрел снарядом — одна запись. Два выстрела звучат вместе. */
export function playTankShot(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(tankShot.key)) {
    return;
  }
  scene.sound.play(tankShot.key, {
    volume: effectLoudness(tankShot.key, tankShot.volume),
  });
}

/** Одна пуля пехоты — одна запись. Следующий выстрел начинает свою. */
export function playInfantryShot(scene: Phaser.Scene): void {
  playMgShot(scene);
}

/** Одна пуля БТР — одна запись. Следующая пуля начинает свою. */
export function playBtrShot(scene: Phaser.Scene): void {
  playMgShot(scene);
}

function playMgShot(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(mgShot.key)) {
    return;
  }
  scene.sound.play(mgShot.key, {
    volume: effectLoudness(mgShot.key, mgShot.volume),
  });
}

/** Один разрыв — одна запись. Два попадания рядом звучат вместе. */
export function playRocketHit(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(rocketHit.key)) {
    return;
  }
  scene.sound.play(rocketHit.key, {
    volume: effectLoudness(rocketHit.key, rocketHit.volume),
  });
}
