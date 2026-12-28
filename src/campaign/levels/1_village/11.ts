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
  { x: 0.32, y: 0.29, h: 95, live: true },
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
 * Секции перечислены слева направо. Ряды прижаты к своим краям дорожки.
 * При удалении секции меняется ширина прохода. Ключи остальных оставляем.
 */
const fences: readonly FenceMark[] = [
  { kind: 'stone', edge: 'left', width: 60, key: 'stone-1' },
  { kind: 'stone', edge: 'left', width: 60, key: 'stone-2' },
  { kind: 'stone', edge: 'left', width: 60, key: 'stone-3' },
  { kind: 'rust', edge: 'right', width: 80, key: 'rust-2' },
  { kind: 'rust', edge: 'right', width: 80, key: 'rust-3' },
  { kind: 'rust', edge: 'right', width: 80, key: 'rust-4' },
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

const original = {
  houses,
  kilns,
  props,
  shorts,
  sandbags,
  barrels,
  rocks,
  townSigns,
  trees,
  lawn,
};

// Общие размеры ближних домов и указателя для обоих вариантов Г+.
const cottage = { ...houses[0], w: 140, h: 100 };
const pinkHouse = { ...houses[2], w: 128, h: 110 };
const sign = { ...townSigns[0], post: 24 };

/** Постановка этапа 3. Опоры привязаны к трём маршрутам из макета. */
const manor = groundMark(494, 1428);
const verge = groundMark(44, 816);
const staged: typeof original = {
  houses: [
    { ...cottage, ...groundMark(146, 1530) },
    {
      ...houses[1],
      ...groundMark(371, 510 * (184 / 26) ** (1 / 0.55)),
      w: 48,
      h: 40,
    },
    { ...pinkHouse, ...manor },
  ],
  trees: [
    { ...trees[0], ...groundMark(266, 510 * (184 / 37) ** (1 / 0.55)), h: 52 },
    { ...trees[1], ...groundMark(196, 1250), h: 84 },
  ],
  // Каждая пара стоит встык. Между крыльями оставляем место под ближнюю пару.
  sandbags: [
    groundMark(239, 980),
    groundMark(320, 800),
    groundMark(401, 980),
  ].flatMap((foot) => [
    { ...foot, dx: -24 },
    { ...foot, dx: 24 },
  ]),
  // Первая бочка перед левыми жердями. У трёх правых общая опора с домом.
  barrels: [
    { ...groundMark(170, 806), horizon: true },
    ...[120, 143, 166].map((dx) => ({ ...manor, horizon: true, dx })),
  ],
  props: [
    { ...props[0], ...groundMark(117, 1200), w: 42, h: 30 },
    { ...props[1], ...groundMark(486, 870), w: 38, h: 32 },
    { ...props[2], ...groundMark(58, 1310), w: 32, h: 26 },
    { ...props[3], ...groundMark(548, 1190), w: 24, h: 20 },
  ],
  rocks: [{ ...groundMark(513, 1040), w: 38, h: 23 }],
  kilns: [{ ...groundMark(581, 1060), radius: 15 }],
  lawn: {
    ...verge,
    span: groundMark(152, 816).x - verge.x,
    bays: ['lawn-1', 'lawn-2', 'lawn-3', 'lawn-4'],
  },
  shorts: [{ ...groundMark(596, 816), sections: 2 }],
  townSigns: [{ ...sign, ...groundMark(106, 650) }],
};

// Размеры сарая и деревьев заданы на линии живого дерева.
const referenceDepth = trees[1].y;
const range: typeof original = {
  houses: [cottage, { ...houses[1], referenceDepth }, pinkHouse],
  trees: trees.map((tree) => ({ ...tree, referenceDepth })),
  props: [
    props[0],
    // Ближний куст остаётся у правых жердей при расширении двора.
    { ...staged.props[1], kind: 'bush', x: 0.78, y: props[1].y, byRoad: true },
    props[2],
    // В узком дворе оставляем просвет с обеих сторон кроны.
    {
      ...props[3],
      kind: 'bush',
      x: (rocks[0].x + kilns[0].x) / 2,
      flowering: true,
    },
  ],
  rocks: [{ ...rocks[0], w: 50, h: 34 }],
  kilns: [{ ...kilns[0], radius: 20 }],
  townSigns: [sign],
  // В исходнике задан центр. До низа видимой кладки ещё около 3% поля.
  sandbags: [sandbags[0], sandbags[2], sandbags[5]].flatMap(({ x, y }) => [
    { x, y: y + 0.03, dx: -24 },
    { x, y: y + 0.03, dx: 24 },
  ]),
  barrels: [
    { ...barrels[0], woodFrame: 'near' },
    // Половина фасада 45,5 клетки. До ряда и между бочками по две клетки.
    ...[52.5, 64.5, 76.5].map((dx): BarrelMark => ({
      x: houses[2].x,
      y: houses[2].y,
      woodFrame: 'far',
      dx,
      horizon: true,
    })),
  ],
  // На опорном поле высотой 225 у оград отступы 60 и 62 от низа.
  lawn: { ...staged.lawn, x: lawn.x, span: 0.26, y: 1 - lawn.y / 225 },
  // Полная высота кладки. По ширине два пролёта должны уместиться до куста.
  shorts: [{ x: 0.97, y: 1 - (lawn.y + 2) / 225, sections: 2, inkHeight: 21 }],
};

/** Картинка 1-1. Пехота, танки и один БТР. Победа, когда убиты все. */
export const picture = makePicture(original);
export const rangePicture = makePicture(range);
export const motionPicture = makePicture(staged);

function makePicture(marks: typeof original): Picture {
  const projected = marks !== original;
  const buildings = marks.houses;
  const wave = [...infantryWave, tankWave, btrWave];
  return {
    id: '1-1',
    ground: projected
      ? projectedGround(buildings, marks === staged)
      : villageGround(buildings),
    breakables: [
      ...fieldMarks('fieldFacades', [
        ...houseFacades(buildings),
        ...kilnFacades(marks.kilns),
      ]),
      ...fieldMarks('props', marks.props),
      ...fieldMarks('shorts', marks.shorts),
      ...fieldMarks('sandbags', marks.sandbags),
      ...fieldMarks('rails', rails),
      ...fieldMarks('barrels', marks.barrels),
      ...fieldMarks('rocks', marks.rocks),
      ...fieldMarks('townSigns', marks.townSigns),
      ...fieldMarks('trees', marks.trees),
      ...fieldMarks('pickets', [marks.lawn]),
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
