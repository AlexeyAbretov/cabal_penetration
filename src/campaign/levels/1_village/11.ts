import { townSign, type DropKind } from '../../../constants';
import type { BarrelMark } from '../../../barrels';
import type {
  FenceMark,
  HouseMark,
  KilnMark,
  PicketMark,
  PropMark,
  RailMark,
  RockMark,
  SandbagMark,
  ShortMark,
  TownSignMark,
  TreeMark,
} from '../../../types';
import type { BtrGroup, InfantryGroup, TankGroup } from '../../../wave';
import { fieldMarks, type Picture } from '../../picture';
import { houseFacades, kilnFacades } from '../../../gfx/fieldFacades';
import { groundMark, waveLane } from '../../../world/village';
import { projectedGround } from './panorama';
import { villageGround } from './ground';

/**
 * Кусты на траве, ниже домов и не на дороге.
 * Большой левый выше штакетника: голые ветки на досках не читаются.
 * Маленькие по краям газона сами очков не дают. Бонус берётся из списка
 * картинки.
 */
const props: readonly PropMark[] = [
  { kind: 'bush', x: 0.2, y: 0.51 },
  { kind: 'bush', x: 0.74, y: 0.72 },
  { kind: 'bush', x: 0.05, y: 0.48, w: 40, h: 32, score: 0 },
  { kind: 'bush', x: 0.9, y: 0.49, w: 36, h: 30, score: 0 },
];

/**
 * Короткий кирпич справа на газоне.
 * Правый край на 20 пикселей правее прежней кладки: от 0.78 на 78 пикселей,
 * низ на 60 пикселей от низа поля. Две секции встык — минимум вдвое длиннее
 * одного листа,
 * лишняя длина уходит влево, к кусту.
 */
const shorts: readonly ShortMark[] = [{ x: 0.78, span: 78, sections: 2 }];

/**
 * Блокпост на дороге.
 * Впереди две секции встык. Слева и справа по две, дальше от центра и от
 * камеры:
 * между крыльями просвет, ближняя пара стоит в нём.
 * Каждая ломается сама. Бонус берётся из списка картинки.
 */
const sandbags: readonly SandbagMark[] = [
  { x: 0.4, y: 0.38, dx: -24 },
  { x: 0.4, y: 0.38, dx: 24 },
  { x: 0.5, y: 0.52, dx: -24 },
  { x: 0.5, y: 0.52, dx: 24 },
  { x: 0.58, y: 0.38, dx: -2 },
  { x: 0.6, y: 0.38, dx: 24 },
];

/**
 * Изба слева, сарай справа от дороги, розовый дом ближе справа.
 * y — доля опорного поля вниз от горизонта. Крыша выше неё на небе.
 * Четыре гранаты роняют дом и бонус из списка картинки: тряска, уход в землю,
 * пыль у цоколя лома. Лом остаётся, с кучи идут дым и огонь.
 */
const houses: readonly HouseMark[] = [
  { kind: 'cottage', x: 0.16, y: 0.19, w: 176, h: 124 },
  { kind: 'shed', x: 0.65, y: 0.07, w: 92, h: 74 },
  { kind: 'manor', x: 0.78, y: 0.23, w: 164, h: 140 },
];

/**
 * Жерди слева и справа от дороги.
 * Каждый забор ломается целиком, остаётся сломанным и берёт долю из списка.
 */
const rails: readonly RailMark[] = [{ side: 'left' }, { side: 'right' }];

/**
 * Штакетник слева на газоне, у стены. Край и длина — прежний рисунок на земле.
 * Подошва на 60 пикселей выше низа поля.
 * Толстый столб начинает секцию. Секция ломается сама, остаётся сломанной и
 * берёт бонус.
 * Для Г+ четыре пролёта заданы в данных. Количество досок на бонусы не влияет.
 */
const lawn: PicketMark = { x: 0.02, y: 60, span: 0.28, floor: true };
const rangeLawn: PicketMark = {
  ...lawn,
  bays: ['lawn-1', 'lawn-2', 'lawn-3', 'lawn-4'],
};

/**
 * Бочка слева у дороги, перед жердями. То же место, где она была на земле.
 * Справа от большого дома, у подошвы. В опорный кадр влезают три:
 * четвёртая уже за правым краем. Каждая берёт долю из списка.
 */
const barrels: readonly BarrelMark[] = [
  { x: 0.3, y: 0.56 },
  { x: 0.78, y: 0.23, dx: 100, horizon: true },
  { x: 0.78, y: 0.23, dx: 123, horizon: true },
  { x: 0.78, y: 0.23, dx: 146, horizon: true },
];

/**
 * Кирпичная печь справа на газоне. То же место, где она была врисована в землю:
 * середина на 0.95 ширины, экватор на половине высоты поля.
 * Очередь колет, четыре гранаты роняют, как дом. Бонус из списка картинки.
 * Прямой низ закрывает газон. С кучи идут дым и огонь.
 */
const kilns: readonly KilnMark[] = [{ x: 0.95, y: 0.5 }];

/**
 * Камень на газоне справа, левее печи. Подошва на кресте из опорного кадра.
 * Очередь колет: крошка с места удара, потом скол. Граната разбивает сразу.
 * Остаётся низкая куча. Доля из списка картинки.
 */
const rocks: readonly RockMark[] = [{ x: 0.8, y: 0.52 }];

const townSigns: readonly TownSignMark[] = [
  {
    text: 'Старая ведерня',
    strike: false,
    x: 0.2,
    y: 0.8,
    post: townSign.post,
  },
];

/**
 * Сухое дерево дальше избы, живое ближе фасада. Те же места, где они были
 * врисованы в землю.
 * Очередь колет: щепки, у живого ещё листья и куча по ширине кроны.
 * Ствол не пропадает. Сухое и живое ставят один лист: пень на месте ствола,
 * крона лежит рядом.
 * Сторона падения зеркалится. У живого куча остаётся. Каждое берёт долю списка.
 */
const trees: readonly TreeMark[] = [
  { x: 0.44, y: 0.13, h: 96, live: false },
  { x: 0.32, y: 0.29, h: 118, live: true },
];

/**
 * Бонусы домов, кустов, короткого кирпича, секций блокпоста, двух заборов у
 * дороги, бочек, печи, камня и деревьев.
 * Забор перед солдатом не роняет. Секции штакетника сюда не вписаны:
 * на каждую сцена добавляет пачку, сколько толстых пролётов на этом окне.
 * Двадцать шесть записей на двадцать четыре объекта без штакетника.
 * Слом роняет одну. Две записи остаются в списке и не выпадают.
 * Четыре пачки, пулемёт, три таблички 500, дробовик, звезда,
 * десять табличек 100, четыре таблички 1000, табличка 5000 и табличка 10000.
 * Бонусы врагов сюда не писать.
 */
const drops: readonly DropKind[] = [
  'grenades',
  'machinegun',
  'bonus',
  'shotgun',
  'star',
  'grenades',
  'ton',
  'ton',
  'ton',
  'ton',
  'ton',
  'ton',
  'ton',
  'bonus',
  'ton',
  'ton',
  'medal',
  'medal',
  'medal',
  'medal',
  'ton',
  'grenades',
  'bonus',
  'grenades',
  'fivek',
  'tenk',
];

/**
 * Бонусы с пехоты. Одиннадцать записей на тридцать бойцов.
 * Кому не досталось — ничего.
 * С одного убийства падает не больше одного бонуса.
 * Пулемёт, дробовик, шесть пачек, таблички 100, 500 и 1000.
 */
const enemyDrops: readonly DropKind[] = [
  'machinegun',
  'shotgun',
  'grenades',
  'grenades',
  'grenades',
  'ton',
  'bonus',
  'medal',
  'grenades',
  'grenades',
  'grenades',
];

/**
 * Забор перед солдатом. Каждая секция — своя середина на дорожке.
 * x — доля ширины: 0 у левого края, 1 у правого.
 * Ширина — лист секции. Слева камень, справа ржавые плиты.
 */
const fences: readonly FenceMark[] = [
  { kind: 'stone', x: 0.032 },
  { kind: 'stone', x: 0.094 },
  { kind: 'stone', x: 0.157 },
  { kind: 'rust', x: 0.715 },
  { kind: 'rust', x: 0.796 },
  { kind: 'rust', x: 0.877 },
  { kind: 'rust', x: 0.958 },
];

/**
 * Пехота 1-1. Тридцать бойцов, пять групп по шесть.
 * На сцене не больше шести. Левый и правый край выпускают бойцов одновременно.
 * Пауза step — между бойцами группы, gap — перед группой своего края.
 * from — край, с которого входят. band — полоса дальней половины опорного
 * поля, как у домов:
 * 0 у горизонта, 1 у ближнего края картинки. Лишняя высота окна впереди.
 * Вторая половина от камеры к горизонту — 0…0.5.
 * Число полосы — центр бойца. Первые группы обоих краёв доходят до горизонта,
 * на глубину дальнего сарая: его середина выше подошвы и выше прежней черты.
 * Каждый пробегает часть ширины, стреляет одной пулей и снова выбирает сторону.
 */
const infantryWave: readonly InfantryGroup[] = [
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0, near: 0.14 },
    step: { min: 380, max: 980 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0, near: 0.14 },
    step: { min: 420, max: 1100 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.16, near: 0.32 },
    step: { min: 360, max: 920 },
    gap: { min: 1500, max: 2600 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0.12, near: 0.3 },
    step: { min: 400, max: 1000 },
    gap: { min: 1700, max: 2900 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.28, near: 0.46 },
    step: { min: 340, max: 880 },
    gap: { min: 1400, max: 2400 },
  },
];

/**
 * Три гусеничных. Полоса выше блокпоста: верхние мешки на 0.38.
 * На сцене не больше двух. Сторона и глубина — при выезде.
 */
const tankWave: TankGroup = {
  kind: 'tank',
  count: 3,
  band: { far: 0.06, near: 0.3 },
  gap: { min: 1600, max: 2800 },
};

const btrWave: BtrGroup = {
  kind: 'btr',
  count: 1,
  band: { far: 0.08, near: 0.28 },
  gap: { min: 0, max: 0 },
};

/** Картинка 1-1. Пехота, танки и один БТР. Победа, когда убиты все. */
export const picture = makePicture(false);
export const rangePicture = makePicture(true);

function makePicture(projected: boolean): Picture {
  const buildings: readonly HouseMark[] = projected
    ? [
        { ...houses[0], ...groundMark(146, 1530), w: 140, h: 100 },
        {
          ...houses[1],
          ...groundMark(371, 510 * (184 / 26) ** (1 / 0.55)),
          w: 48,
          h: 40,
        },
        { ...houses[2], ...groundMark(494, 1428), w: 128, h: 110 },
      ]
    : houses;
  const row = projected
    ? barrels.map((mark, i) =>
        i === 0
          ? { ...mark, x: 0.32, y: 0.69 }
          : {
              ...mark,
              x: 0.83,
              dx: (i - 1) * 23,
              y: 0.84,
            },
      )
    : barrels;
  const woods = projected
    ? [
        {
          ...trees[0],
          ...groundMark(266, 510 * (184 / 37) ** (1 / 0.55)),
          h: 52,
        },
        { ...trees[1], ...groundMark(196, 1250), h: 84 },
      ]
    : trees;
  const bags = projected
    ? sandbags.map((mark) => ({ ...mark, y: mark.y === 0.52 ? 0.74 : 0.61 }))
    : sandbags;
  const wave = [...infantryWave, tankWave, btrWave];
  return {
    id: '1-1',
    ground: projected ? projectedGround(buildings) : villageGround(buildings),
    breakables: [
      ...fieldMarks('fieldFacades', [
        ...houseFacades(buildings),
        ...kilnFacades(kilns),
      ]),
      ...fieldMarks('props', props),
      ...fieldMarks('shorts', shorts),
      ...fieldMarks('sandbags', bags),
      ...fieldMarks('rails', rails),
      ...fieldMarks('barrels', row),
      ...fieldMarks('rocks', rocks),
      ...fieldMarks('townSigns', townSigns),
      ...fieldMarks('trees', woods),
      ...fieldMarks('pickets', [projected ? rangeLawn : lawn]),
    ],
    fences,
    drops,
    enemyDrops,
    wave: projected
      ? wave.map((group) => ({
          ...group,
          band: {
            far: waveLane(group.band.far, group.kind !== 'infantry'),
            near: waveLane(group.band.near, group.kind !== 'infantry'),
          },
        }))
      : wave,
  };
}
