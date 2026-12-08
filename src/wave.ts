import { scaleCount } from './difficulty';

/** Случайная пауза, миллисекунды от и до. */
export type Wait = {
  min: number;
  max: number;
};

/** Случай внутри паузы. Если верх меньше низа, пауза нулевая. */
export function waitMs(gap: Wait): number {
  return gap.min + Math.random() * Math.max(0, gap.max - gap.min);
}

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

/**
 * Бомбардировщик. count — сколько заходов на картинке.
 * Полоску ENEMY эти заходы не едят.
 * gap — пауза перед следующим. Без поля берётся пауза из констант.
 */
export type BomberGroup = {
  kind: 'bomber';
  count: number;
  gap?: Wait;
};

/** Описание волны картинки: пехота, броня, вертолёт или бомбардировщик. */
export type WaveOrder =
  InfantryGroup | ArmorGroup | HelicopterGroup | BomberGroup;

export function isInfantry(group: WaveOrder): group is InfantryGroup {
  return group.kind === 'infantry';
}

function isTank(group: WaveOrder): group is TankGroup {
  return group.kind === 'tank';
}

function isBtr(group: WaveOrder): group is BtrGroup {
  return group.kind === 'btr';
}

export function isArmor(group: WaveOrder): group is ArmorGroup {
  return isTank(group) || isBtr(group);
}

export function isHelicopter(group: WaveOrder): group is HelicopterGroup {
  return group.kind === 'helicopter';
}

export function isBomber(group: WaveOrder): group is BomberGroup {
  return group.kind === 'bomber';
}

/**
 * Сколько сегментов полоски ENEMY даёт волна картинки.
 * Заходы бомбардировщика в полоску не входят.
 */
export function waveQuota(wave: readonly WaveOrder[]): number {
  return wave.reduce((sum, group) => {
    if (isBomber(group)) {
      return sum;
    }
    return sum + group.count;
  }, 0);
}

/**
 * Волна с новым числом бойцов. Записи картинки не меняет.
 * У каждой группы растёт поле count.
 */
export function scaleWave(
  wave: readonly WaveOrder[],
  enemies: number,
): readonly WaveOrder[] {
  if (enemies === 1) {
    return wave;
  }
  return wave.map((group) => ({
    ...group,
    count: scaleCount(group.count, enemies),
  }));
}
