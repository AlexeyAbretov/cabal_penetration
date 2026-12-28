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
  /**
   * Вилла 2-4. Лист `villa_big.png`.
   * `w`/`h` — пиксели листа, глубина не уменьшает.
   * Подошва на доле `y`. Левый край — `pin: 'left'`.
   */
  | 'villa'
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
  /** Доля поля: 0 слева, 1 справа. Середина фасада, если нет pin. */
  x: number;
  /**
   * left — x это левый край фасада, не середина.
   * Широкое окно не отодвигает дом от края кадра.
   */
  pin?: 'left';
  /**
   * Доля опорного поля вниз от горизонта: низ стены.
   * Крыша выше этой доли заходит на небо. Лишняя высота
   * кадра остаётся впереди.
   */
  y: number;
  /** Пиксели у ближнего края или на указанной опорной глубине Г+. */
  w: number;
  h: number;
  referenceDepth?: number;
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
