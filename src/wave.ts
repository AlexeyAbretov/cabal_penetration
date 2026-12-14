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
   * Пауза перед волной, как gap у бомбардировщика.
   * Без поля волна не ждёт соседнюю: старт по afterWaves.
   * С полем отсчёт идёт, когда предыдущая группа списка
   * уже выпущена. У первой — когда открылся afterWaves.
   * Первая машина ждёт hold, дальше машины делит gap.
   */
  hold?: Wait;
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
 * Вертолёт. Полоса band — доли высоты неба: 0 у верха кадра, 1 у горизонта.
 * Едет поперёк, как танк, и стреляет двумя ракетами.
 * Винт выше полозьев: слишком малый far уходит за верх сцены.
 */
export type HelicopterGroup = {
  kind: 'helicopter';
  count: number;
  band: { far: number; near: number };
  gap: Wait;
  /**
   * Пауза перед волной, как gap у бомбардировщика.
   * Без поля группа не ждёт предыдущую.
   * С полем отсчёт идёт, когда предыдущая уже выпущена.
   * Первый вылет ждёт hold, дальше вылеты делит gap.
   */
  hold?: Wait;
  afterWaves?: number;
  /**
   * Сколько машин этой группы держит небо сразу.
   * Без поля вертолёт одиночка: на сцене таких не больше одного.
   * Звено не выходит, пока жив чужой или одиночки ещё не выпущены.
   * Пауза gap между вылетами не даёт встать в одну точку.
   */
  flight?: number;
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

/**
 * Водолаз. Полоса — глубина воды, как у пехоты: 0 у горизонта,
 * 1 у ближнего края. По горизонтали сам ищет открытую воду.
 * Без still бегает по воде. Со still стоит на месте.
 */
export type DiverGroup = {
  kind: 'diver';
  count: number;
  band: { far: number; near: number };
  /** Пауза между всплытиями. */
  step: Wait;
  /**
   * Пауза перед группой. У первой — от старта картинки.
   */
  gap: Wait;
  /**
   * Не бегает. Всплывает, стреляет и уходит под воду
   * на том же месте, затем снова.
   */
  still?: boolean;
  /**
   * Сколько фигур вода держит сразу.
   * Без поля берётся число из констант.
   */
  cap?: number;
};

/**
 * Катер с пулемётом. Выходит слева в открытой воде и идёт до пляжа.
 * Дальше стоит и стреляет очередью как БТР.
 * Глубину выбирает сам, только там, где есть море.
 */
export type BoatGroup = {
  kind: 'boat';
  count: number;
  gap: Wait;
  /**
   * Пауза перед волной. Без поля первая машина ждёт gap.
   * С полем отсчёт идёт, когда предыдущая группа списка
   * уже выпущена.
   */
  hold?: Wait;
  /**
   * После какой волны пехоты выходит катер — по выпуску,
   * не по зачистке. Без поля — сразу.
   */
  afterWaves?: number;
};

/**
 * Описание волны картинки: пехота, броня, катер,
 * вертолёт или бомбардировщик.
 */
export type WaveOrder =
  | InfantryGroup
  | DiverGroup
  | ArmorGroup
  | BoatGroup
  | HelicopterGroup
  | BomberGroup;

export function isInfantry(group: WaveOrder): group is InfantryGroup {
  return group.kind === 'infantry';
}

export function isDiver(group: WaveOrder): group is DiverGroup {
  return group.kind === 'diver';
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

export function isBoat(group: WaveOrder): group is BoatGroup {
  return group.kind === 'boat';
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
