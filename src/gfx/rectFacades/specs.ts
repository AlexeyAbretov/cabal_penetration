import {
  arch,
  house as archStats,
  house as stairStats,
  stair,
  statue,
  house as statueStats,
} from '../../constants';
import type { ArchMark, StairMark, StatueMark } from '../../types/index';
import {
  archRemainsHeight,
  drawArchRemains,
  paintArchFrame,
} from '../archDraw';
import {
  drawStairRemains,
  paintStairFrame,
  stairRemainsHeight,
} from '../stairDraw';
import {
  drawStatueRemains,
  paintStatueFrame,
  statueRemainsHeight,
} from '../statueDraw';
import type { RectFacadeSpec } from '../facadeBuilding';

export const stairRectSpec = (): RectFacadeSpec<StairMark> => ({
  idPrefix: 'stair',
  blasts: stairStats.blasts,
  breakScore: stair.score,
  collapseMs: stair.collapseMs,
  remains: stair.remains,
  debrisKind: 'stone',
  seatDepth: 1.05,
  dustDepth: 1.14,
  paintFrame: (_mark, w, h, stage) => paintStairFrame(w, h, stage),
  paintRemains: (art) => drawStairRemains(art),
  remainsHeight: (h) => stairRemainsHeight(h),
});

export const archRectSpec = (): RectFacadeSpec<ArchMark> => ({
  idPrefix: 'arch',
  blasts: archStats.blasts,
  breakScore: arch.score,
  collapseMs: arch.collapseMs,
  remains: arch.remains,
  debrisKind: 'stone',
  seatDepth: 1.05,
  dustDepth: 1.14,
  paintFrame: (_mark, w, h, stage) => paintArchFrame(w, h, stage),
  paintRemains: (art) => drawArchRemains(art),
  remainsHeight: (h) => archRemainsHeight(h),
});

export const statueRectSpec = (): RectFacadeSpec<StatueMark> => ({
  idPrefix: 'statue',
  blasts: statueStats.blasts,
  breakScore: statue.score,
  collapseMs: statue.collapseMs,
  remains: statue.remains,
  debrisKind: 'stone',
  seatDepth: 1.05,
  dustDepth: 1.14,
  paintFrame: (mark, w, h, stage) =>
    paintStatueFrame(w, h, mark.variant, stage),
  paintRemains: (art) => drawStatueRemains(art),
  remainsHeight: (h) => statueRemainsHeight(h),
});
