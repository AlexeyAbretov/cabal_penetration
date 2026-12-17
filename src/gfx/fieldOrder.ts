import type Phaser from 'phaser';

/**
 * Контейнер поля рисует детей списком.
 * Глубина спрайта этот порядок не меняет.
 * foot — подошва. Кто ближе к дорожке, тот позже
 * в своих слотах и закрывает дальнего.
 * Земля и дома без метки остаются на месте.
 * follower с той же подошвой встаёт сразу за image.
 */
/**
 * Шаг подошвы в глубине сцены — 1/10000.
 * Посадка ближе своего листа на половину шага:
 * сосед на пиксель ближе её закрывает.
 */
export const seatGap = 0.00005;

const feet = new WeakMap<Phaser.GameObjects.GameObject, number>();

type Ranked = {
  foot: number;
  index: number;
  child: Phaser.GameObjects.GameObject;
};

export function orderByFoot(
  image: Phaser.GameObjects.GameObject,
  sole: number,
  follower?: Phaser.GameObjects.GameObject,
): void {
  feet.set(image, sole);
  if (follower) {
    feet.set(follower, sole);
  }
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
  if (follower) {
    placeAfter(list, image, follower);
  }
}

/** Сразу за image. Та же подошва, рисуется следом. */
function placeAfter(
  list: Phaser.GameObjects.GameObject[],
  image: Phaser.GameObjects.GameObject,
  follower: Phaser.GameObjects.GameObject,
): void {
  const imageAt = list.indexOf(image);
  const followAt = list.indexOf(follower);
  if (imageAt < 0 || followAt < 0 || followAt === imageAt + 1) {
    return;
  }
  list.splice(followAt, 1);
  const next = list.indexOf(image);
  list.splice(next + 1, 0, follower);
}
