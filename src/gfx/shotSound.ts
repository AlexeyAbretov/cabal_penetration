/**
 * Записи выстрела: пуск ракеты, тяжёлый снаряд, пуля пехоты и БТР,
 * разрыв.
 */
import Phaser from 'phaser';
import { burstSound, heavyShot, mgShot, rocketShot } from '../constants';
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
export function playHeavyShot(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(heavyShot.key)) {
    return;
  }
  scene.sound.play(heavyShot.key, {
    volume: effectLoudness(heavyShot.key, heavyShot.volume),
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
export function playBurstSound(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(burstSound.key)) {
    return;
  }
  scene.sound.play(burstSound.key, {
    volume: effectLoudness(burstSound.key, burstSound.volume),
  });
}
