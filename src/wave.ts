/** Случайная пауза, миллисекунды от и до. */
export type Wait = {
  min: number;
  max: number;
};

/**
 * Группа пехоты. Входит с края поля и бегает по своей полосе глубины.
 * far ближе к горизонту, near ближе к камере.
 * Доли опорного поля от горизонта, как у домов: 0 у горизонта, 1 у ближнего
 * края картинки.
 * Лишняя высота окна остаётся впереди и в полосу не входит.
 */
export type InfantryGroup = {
  kind: 'infantry';
  count: number;
  from: 'left' | 'right';
  band: { far: number; near: number };
  /** Пауза между бойцами этой группы. */
  step: Wait;
  /**
   * Пауза перед группой на этом краю. У первой группы края — от старта
   * картинки.
   */
  gap: Wait;
};

/**
 * Броня с листами: гусеничный танк, БТР. С края на случайной глубине
 * полосы едут поперёк. far ближе к горизонту, near ближе к камере.
 */
export type ArmorWaveGroup = {
  kind: 'tank' | 'btr';
  count: number;
  band: { far: number; near: number };
  /** Пауза перед следующей машиной этой группы. */
  gap: Wait;
  /**
   * После какой волны пехоты идёт броня — по выпуску на поле, не по
   * зачистке. Отстающий край: волна уже идёт или выпущена целиком.
   * Без поля: БТР — 1, танк — 3.
   */
  afterWaves?: number;
};

export type TankGroup = ArmorWaveGroup & { kind: 'tank' };
export type BtrGroup = ArmorWaveGroup & { kind: 'btr' };
export type ArmorGroup = TankGroup | BtrGroup;

/**
 * Вертолёт. Полоса band — доли высоты неба: 0 у горизонта, 1 у верхушки
 * кадра. Едет поперёк, как танк, и стреляет двумя ракетами.
 */
export type HelicopterGroup = {
  kind: 'helicopter';
  count: number;
  band: { far: number; near: number };
  gap: Wait;
  afterWaves?: number;
};

/** Описание волны картинки: пехота, броня с листом или вертолёт. */
export type WaveOrder = InfantryGroup | ArmorGroup | HelicopterGroup;

export function isInfantry(group: WaveOrder): group is InfantryGroup {
  return group.kind === 'infantry';
}

export function isTank(group: WaveOrder): group is TankGroup {
  return group.kind === 'tank';
}

export function isBtr(group: WaveOrder): group is BtrGroup {
  return group.kind === 'btr';
}

export function isArmor(group: WaveOrder): group is ArmorGroup {
  return isTank(group) || isBtr(group);
}

export function isHelicopter(group: WaveOrder): group is HelicopterGroup {
  return group.kind === 'helicopter';
}

/** Сколько сегментов полоски ENEMY даёт волна картинки. */
export function waveQuota(wave: readonly WaveOrder[]): number {
  return wave.reduce((sum, group) => sum + group.count, 0);
}
