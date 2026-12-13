export type BuildingKind =
  | 'cottage'
  | 'shed'
  | 'manor'
  | 'hut'
  | 'hangar'
  /**
   * Левый ангар торцом, лист `hangar-front.png`.
   * `w`/`h` — пиксели на поле, без ужатия по глубине.
   */
  | 'hangarFront'
  /**
   * Правый угловой ангар, лист `hangar-corner.png`.
   * `w`/`h` — пиксели на поле, без ужатия по глубине.
   */
  | 'hangarCorner'
  /**
   * Каменное бунгало. Лист по повороту, четыре облика.
   * Трещины и остов — как у ангара. Глубина уменьшает.
   */
  | 'bungalow'
  | 'ruin'
  | 'gate';

/**
 * Поворот листа. front — только фасад.
 * right — фасад уходит вправо, слева боковая стена.
 * left — фасад уходит влево, справа боковая стена.
 */
export type BungalowFacing = 'front' | 'right' | 'left';

/**
 * Клетка листа 2×2. 0 — верхний левый, 1 — верхний правый,
 * 2 — нижний левый, 3 — нижний правый.
 */
export type BungalowLook = 0 | 1 | 2 | 3;

type HousePlace = {
  /** Доля поля: 0 слева, 1 справа. Середина фасада. */
  x: number;
  /**
   * Доля опорного поля вниз от горизонта: низ стены.
   * Крыша выше этой доли заходит на небо. Лишняя высота
   * кадра остаётся впереди.
   */
  y: number;
  /** Пиксели у ближнего края, до масштаба глубины. */
  w: number;
  h: number;
};

export type HouseMark =
  | (HousePlace & {
      kind: Exclude<BuildingKind, 'bungalow'>;
    })
  | (HousePlace & {
      kind: 'bungalow';
      facing: BungalowFacing;
      look: BungalowLook;
    });
