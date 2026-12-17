import type Phaser from 'phaser';

/**
 * Контейнер поля рисует детей списком.
 * Глубина спрайта этот порядок не меняет.
 * foot — подошва. Кто ближе к дорожке, тот позже
 * в своих слотах и закрывает дальнего.
 * Земля и дома без метки остаются на месте.
 */
const feet = new WeakMap<Phaser.GameObjects.GameObject, number>();

type Ranked = {
  foot: number;
  index: number;
  child: Phaser.GameObjects.GameObject;
};

export function orderByFoot(
  image: Phaser.GameObjects.GameObject,
  sole: number,
): void {
  feet.set(image, sole);
  const parent = image.parentContainer;
  if (!parent) {
    return;
  }
  const list = parent.list;
  const slots: number[] = [];
  const ranked: Ranked[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const child = list[i];
    if (!child) {
      continue;
    }
    const foot = feet.get(child);
    if (foot === undefined) {
      continue;
    }
    slots.push(i);
    ranked.push({ foot, index: i, child });
  }
  ranked.sort((a, b) => a.foot - b.foot || a.index - b.index);
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    const child = ranked[i]?.child;
    if (slot === undefined || !child || list[slot] === child) {
      continue;
    }
    list[slot] = child;
  }
}
