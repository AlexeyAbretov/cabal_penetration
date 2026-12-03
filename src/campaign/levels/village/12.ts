import type { DropKind } from '../../../constants';
import { fieldMarks, type Picture } from '../../picture';
import type { RectFacadeMark } from '../../../gfx/fieldFacades';
import {
  archFacades,
  houseFacades,
  stairFacades,
  statueFacades,
} from '../../../gfx/fieldFacades';
import type { FenceMark } from '../../../types/fence';
import type { HouseMark } from '../../../types/house';
import type { PropMark } from '../../../types/prop';
import type { RockMark } from '../../../types/rock';
import type { ArchMark } from '../../../types/arch';
import type { RuinMark } from '../../../types/ruins';
import type { StatueMark } from '../../../types/statue';
import type { TownSignMark } from '../../../types/townSign';
import type { StairMark } from '../../../types/stair';
import type { TreeMark } from '../../../types/tree';
import type { BtrGroup, InfantryGroup, TankGroup } from '../../../wave';
import { approachGround } from './approach';

/**
 * 1-2. Дорога к аэродрому. Волна — сорок два пехотинца.
 * Изба — отдельный дом. Четыре гранаты роняют её так же, как на 1-1,
 * и она берёт долю из списка картинки.
 * Справа стена руин: прежний фасад, нарезанный на средние квадраты.
 * Швов и пустот между ними нет. Блок ломается сам и разлетается
 * кусками с пылью.
 * Пустой столбец оставляет кучу на подошве, как стена.
 * Если снять опору, верхние падают на нижний блок. Ничего не роняет.
 * Пустая полоска избу не роняет и не валит. Стена стоит как есть.
 * Сухое дерево ломается как на 1-1 и роняет бонус.
 * Камень и большой куст справа от дороги ломаются как на 1-1: крошка или
 * листва, куча, бонус из списка.
 * Лестница и каменная арка слева: трещины без дыр, низкий остов без огня.
 * Три статуи на газоне: лиса, козёл и журавль. Трещины, осколки, 30% снизу.
 * Слева от лисы знак конца пункта «Старая ведерня»: красная черта,
 * две трубы. Вмятины, слом надвое, искры. Ничего не роняет.
 * Кирпич по бокам — лист забора перед солдатом.
 * Оранжевый крест на референсе — прицел аркады, сюда не переносится.
 */
const houses: readonly HouseMark[] = [
  { kind: 'hut', x: 0.12, y: 0.3, w: 150, h: 112 },
];

/**
 * Стена справа. Тот же фасад руины, пять на пять средних квадратов.
 * Сверху вниз, без пустых клеток.
 */
const ruins: readonly RuinMark[] = [
  {
    x: 0.88,
    y: 0.48,
    rows: ['BBBBB', 'BBBBB', 'BBBBB', 'BBBBB', 'BBBBB'],
  },
];

/**
 * Забор перед солдатом. Каждая секция — своя середина на дорожке.
 * x — доля ширины: 0 у левого края, 1 у правого.
 * Ширина — лист секции. Слева и справа кирпич.
 */
const fences: readonly FenceMark[] = [
  { kind: 'brick', x: 0.032 },
  { kind: 'brick', x: 0.093 },
  { kind: 'brick', x: 0.155 },
  { kind: 'brick', x: 0.784 },
  { kind: 'brick', x: 0.845 },
  { kind: 'brick', x: 0.907 },
  { kind: 'brick', x: 0.968 },
];

/**
 * Сухое дерево слева от дороги. То же место, где оно было врисовано в землю.
 * Ствол не пропадает: пень на месте ствола, крона лежит рядом, сторона падения
 * зеркалится.
 * Один бонус из списка картинки.
 */
const trees: readonly TreeMark[] = [{ x: 0.28, y: 0.26, h: 124, live: false }];

/**
 * Камень справа от дороги. То же место, где он был врисован тремя овалами.
 * Подошва чуть ниже прежней середины, чтобы гребень остался на той высоте.
 */
const rocks: readonly RockMark[] = [{ x: 0.7, y: 0.47 }];

/**
 * Большой куст на газоне справа: на полторы глубины выше камня, чуть правее
 * гребня.
 * Бонус берётся из списка картинки.
 */
const props: readonly PropMark[] = [{ kind: 'bush', x: 0.7, y: 0.15 }];

/**
 * Каменный марш слева от дороги, у стены избы и синей двери.
 * Четыре гранаты роняют, как дом. Остаётся 15% высоты.
 */
const stairs: readonly StairMark[] = [{ x: 0.318, y: 0.52, w: 100, h: 92 }];

/**
 * Арка на газоне левее лестницы, ближе к горизонту.
 * Четыре гранаты роняют, как дом. Остаётся 30% высоты.
 */
const arches: readonly ArchMark[] = [{ x: 0.4, y: 0.18, w: 50, h: 60 }];

/**
 * Статуи на газоне у дороги: четыре гранаты роняют, как дом.
 * Остаётся 30% высоты. Бонус из списка картинки.
 */
const statues: readonly StatueMark[] = [
  { variant: 'fox', x: 0.67, y: 0.2, w: 40, h: 68 },
  { variant: 'goat', x: 0.18, y: 0.7, w: 36, h: 66 },
  { variant: 'crane', x: 0.1, y: 0.65, w: 38, h: 72 },
];

/**
 * Конец «Старой ведерни» слева от лисы, чуть ближе к камере.
 * Красная черта сверху слева вниз направо. В список бонусов не входит.
 */
const townSigns: readonly TownSignMark[] = [
  {
    text: 'Старая ведерня',
    strike: true,
    x: 0.6,
    y: 0.21,
    post: 45,
  },
];

/**
 * Изба, лестница, арка, три статуи, сухое дерево, камень и куст —
 * девять объектов и десять записей. Одна доля несёт две,
 * остальные по одной случайной.
 * Руины справа в список не входят.
 */
const drops: readonly DropKind[] = [
  'grenades',
  'bonus',
  'medal',
  'grenades',
  'grenades',
  'bonus',
  'grenades',
  'grenades',
  'grenades',
  'bonus',
];

/**
 * Бонусы с пехоты. Восемь записей на сорок два бойца: кому не досталось —
 * ничего.
 * Список может быть и длиннее волны: тогда с одного убийства падает несколько.
 * Пулемёт, дробовик, две пачки, таблички 100, 500, 1000 и звезда
 * 2000.
 */
const enemyDrops: readonly DropKind[] = [
  'machinegun',
  'shotgun',
  'grenades',
  'grenades',
  'ton',
  'bonus',
  'medal',
  'star',
];

/**
 * Пехота 1-2. Сорок два бойца, семь групп по шесть.
 * На сцене не больше шести. Левый и правый край выпускают бойцов одновременно.
 * Пауза step — между бойцами группы, gap — перед группой своего края.
 * from — край, с которого входят. band — полоса дальней половины опорного
 * поля, как у домов:
 * 0 у горизонта, 1 у ближнего края картинки. Лишняя высота окна впереди.
 * Вторая половина от камеры к горизонту — 0…0.5.
 * Число полосы — центр бойца. Первые группы обоих краёв доходят до горизонта.
 * Дальше полосы спускаются к середине поля.
 * Каждый пробегает часть ширины, стреляет одной пулей и снова выбирает сторону.
 */
const infantryWave: readonly InfantryGroup[] = [
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0, near: 0.12 },
    step: { min: 380, max: 980 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0, near: 0.12 },
    step: { min: 420, max: 1100 },
    gap: { min: 700, max: 1200 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.14, near: 0.26 },
    step: { min: 360, max: 920 },
    gap: { min: 1500, max: 2600 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0.12, near: 0.28 },
    step: { min: 400, max: 1000 },
    gap: { min: 1700, max: 2900 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.26, near: 0.38 },
    step: { min: 340, max: 880 },
    gap: { min: 1400, max: 2400 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'right',
    band: { far: 0.24, near: 0.4 },
    step: { min: 380, max: 960 },
    gap: { min: 1600, max: 2700 },
  },
  {
    kind: 'infantry',
    count: 6,
    from: 'left',
    band: { far: 0.36, near: 0.48 },
    step: { min: 340, max: 860 },
    gap: { min: 1400, max: 2400 },
  },
];

/**
 * Четыре гусеничных. Полоса выше блокпоста и руин.
 * Сторона и глубина — при выезде.
 */
const tankWave: TankGroup = {
  kind: 'tank',
  count: 4,
  band: { far: 0.06, near: 0.3 },
  gap: { min: 1600, max: 2800 },
};

const btrWave: BtrGroup = {
  kind: 'btr',
  count: 1,
  band: { far: 0.1, near: 0.26 },
  gap: { min: 0, max: 0 },
};

const rectFacades: readonly RectFacadeMark[] = [
  ...houseFacades(houses),
  ...stairFacades(stairs),
  ...archFacades(arches),
  ...statueFacades(statues),
];

/**
 * Картинка 1-2. Сорок два пехотинца и четыре танка.
 * Победа, когда убиты все.
 */
export const picture: Picture = {
  id: '1-2',
  boss: false,
  ground: approachGround(houses, stairs),
  breakables: [
    ...fieldMarks('fieldFacades', rectFacades),
    ...fieldMarks('ruins', ruins),
    ...fieldMarks('trees', trees),
    ...fieldMarks('rocks', rocks),
    ...fieldMarks('props', props),
    ...fieldMarks('townSigns', townSigns),
  ],
  fences,
  drops,
  enemyDrops,
  wave: [...infantryWave, tankWave, btrWave],
};
