import { houseFacades } from '../../../gfx/fieldFacades';
import type { FenceMark, HouseMark, RockMark, TreeMark } from '../../../types';
import type { BtrGroup, DiverGroup, TankGroup } from '../../../wave';
import { fieldMarks, type Picture } from '../../picture';
import { lakeGround, lakeYardShare } from './lake';

/**
 * Вилла слева на газоне над озером.
 * Подошва на верхнем крае воды, левый край у края кадра.
 * Лист 224×192. Очередь колет, четыре гранаты роняют.
 */
const houses: readonly HouseMark[] = [
  {
    kind: 'villa',
    pin: 'left',
    x: 0,
    y: lakeYardShare,
    w: 224,
    h: 192,
  },
];

const fences: readonly FenceMark[] = [
  { kind: 'brick', x: 0.032 },
  { kind: 'brick', x: 0.093 },
  { kind: 'brick', x: 0.155 },
  { kind: 'brick', x: 0.215 },
  { kind: 'brick', x: 0.275 },
];

const trees: readonly TreeMark[] = [
  { x: 0.05, y: 0.4, h: 176, live: true },
  { x: 0.9, y: 0.25, h: 176, live: true },
];

const rocks: readonly RockMark[] = [
  { kind: 'facet', variant: 'ridge', x: 0.3, y: 0.05 },
  { kind: 'facet', variant: 'spike', x: 0.5, y: 0.1 },
  { kind: 'facet', variant: 'lean', x: 0.6, y: 0.15 },
];

const tankWave: TankGroup = {
  kind: 'tank',
  count: 4,
  band: { far: 0.14, near: 0.14 },
  gap: { min: 1600, max: 2800 },
};

/** Два БТР на газоне над озером, вместе с танками. */
const btrWave: BtrGroup = {
  kind: 'btr',
  count: 2,
  band: { far: 0.14, near: 0.14 },
  gap: { min: 1400, max: 2200 },
};

/**
 * Открытая вода озера. Газон над ней кончается около 0.16.
 * Ближняя трава у дорожки в полосу не входит.
 */
const inLake = { far: 0.24, near: 0.78 };

/**
 * Тридцать водолазов. cap — сколько озеро держит сразу.
 * Не бегают: всплывают, стреляют и уходят под воду на месте.
 */
const diverWave: DiverGroup = {
  kind: 'diver',
  count: 30,
  cap: 6,
  still: true,
  band: inLake,
  step: { min: 900, max: 1600 },
  gap: { min: 800, max: 1400 },
};

/**
 * Картинка 2-4. Земля: трава, озеро, берега, газон, лес.
 * Слева на газоне вилла. Два дерева. Камни: плита, зуб и клин.
 * Водолазы в озере не бегают: всплывают и погружаются.
 * Их тридцать, сразу шестеро. Четыре танка и два БТР на газоне.
 * Из объектов выпадают пачки и оба ствола. Слом даёт очки.
 */
export const picture: Picture = {
  id: '2-4',
  ground: lakeGround(),
  breakables: [
    ...fieldMarks('fieldFacades', houseFacades(houses)),
    ...fieldMarks('trees', trees),
    ...fieldMarks('rocks', rocks),
  ],
  fences,
  drops: [
    'machinegun',
    'shotgun',
    'grenades',
    'grenades',
    'grenades',
    'grenades',
  ],
  enemyDrops: [
    'machinegun',
    'machinegun',
    'shotgun',
    'shotgun',
    'grenades',
    'grenades',
    'grenades',
    'grenades',
    'star',
    'medal',
    'medal',
    'bonus',
    'ton',
  ],
  wave: [tankWave, btrWave, diverWave],
};
