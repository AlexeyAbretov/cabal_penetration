import Phaser from 'phaser';
import { hangar, house as houseStats } from '../../constants';
import type { HouseMark } from '../../types/index';
import {
  breaksLikeHangar,
  buildingBox,
  drawBuilding,
  drawHangarRemains,
  drawScrap,
  facadeBands,
  hangarScrapHeight,
  isHangarKind,
  scrapHeight,
} from '../buildings';
import { captureBungalowSheets, drawBungalow } from '../bungalowSheet';
import { captureHangarCornerSheet } from '../hangarCornerSheet';
import { captureHangarFrontSheet } from '../hangarFrontSheet';
import {
  captureVillaBigSheet,
  drawVillaBig,
  villaBigBox,
} from '../villaBigSheet';
import {
  spawnFacadeCollapseDust,
  type RectFacadeSpec,
  type RectFacadeUnit,
} from '../facadeBuilding';
import type { RuinFire } from '../ruinFire';
import type { DebrisKind } from '../debris';
import { blit } from '../blit';

export type HouseFacadeHooks = {
  scene: Phaser.Scene;
  fire: RuinFire;
  ignite: (unit: RectFacadeUnit<HouseMark>) => void;
};

export function houseRectSpec(
  hooks: HouseFacadeHooks,
): RectFacadeSpec<HouseMark> {
  return {
    idPrefix: 'house',
    blasts: houseStats.blasts,
    breakScore: houseStats.score,
    collapseMs: houseStats.collapseMs,
    remains: houseStats.scrap,
    debrisKind: 'brick',
    seatDepth: 1.1,
    dustDepth: 1.16,
    sceneDepth: (mark, sole) =>
      mark.kind === 'bungalow' || isHangarKind(mark.kind)
        ? 2.5 + sole / 10000
        : undefined,
    wobbleAmp: 0.018,
    sprayHeights: [0.18, 0.5, 0.88],
    beforeUnitPlace: (scene, mark) => {
      if (mark.kind === 'hangarCorner') {
        captureHangarCornerSheet(scene);
      } else if (mark.kind === 'hangarFront') {
        captureHangarFrontSheet(scene);
      } else if (mark.kind === 'bungalow') {
        captureBungalowSheets(scene);
      } else if (mark.kind === 'villa') {
        captureVillaBigSheet(scene);
      }
    },
    layoutBox: (mark, fld) => {
      if (mark.kind !== 'villa') {
        return buildingBox(mark.w, mark.h, mark.y, fld, mark.kind);
      }
      return (
        villaBigBox(fld, mark.y) ??
        buildingBox(mark.w, mark.h, mark.y, fld, mark.kind)
      );
    },
    paintFrame: (mark, w, h, stage) => {
      if (mark.kind === 'villa') {
        return drawVillaBig(w, h, stage);
      }
      if (mark.kind === 'bungalow') {
        return drawBungalow(w, h, mark.facing, mark.look, stage);
      }
      return drawBuilding(mark.kind, w, h, stage);
    },
    paintRemains: (art) => art,
    remainsHeight: (h) => scrapHeight(h),
    debrisAt: (mark, unit, worldY) => chipOf(mark, unit, worldY),
    hideScrapOnCollapseBegin: (mark) => breaksLikeHangar(mark.kind),
    paintScrapOnAdvance: (mark) => breaksLikeHangar(mark.kind),
    paintScrapCustom: (unit) => paintHouseScrap(hooks.scene, unit),
    onScrap: (unit) => hooks.ignite(unit),
    onStep: (delta) => {
      hooks.fire.step(delta);
    },
    onDraw: () => {
      hooks.fire.draw();
    },
    sinkDrop: (mark, h, t) => {
      const maxDrop = breaksLikeHangar(mark.kind)
        ? Math.round(h * (1 - hangar.remains))
        : h;
      return Math.round(t * maxDrop);
    },
    dustSpawn: (puffs, left, right, bottom, width) => {
      spawnFacadeCollapseDust(puffs, left, right, bottom, width);
    },
  };
}

function paintHouseScrap(
  scene: Phaser.Scene,
  unit: RectFacadeUnit<HouseMark>,
): void {
  const stump = breaksLikeHangar(unit.mark.kind);
  const h = stump ? hangarScrapHeight(unit.h) : scrapHeight(unit.h);
  const art = stump
    ? unit.art
      ? drawHangarRemains(unit.art)
      : null
    : drawScrap(unit.w, h);
  if (!art) {
    unit.scrap.setVisible(false);
    return;
  }
  blit(scene, unit.scrapKey, art);
  unit.scrap.setTexture(unit.scrapKey);
  unit.scrap.setDisplaySize(unit.w, h);
  unit.scrap.setVisible(true);
}

function chipOf(
  mark: HouseMark,
  unit: RectFacadeUnit<HouseMark>,
  y: number,
): DebrisKind {
  if (mark.kind === 'gate') {
    return 'spark';
  }
  if (mark.kind === 'ruin') {
    return 'brick';
  }
  if (mark.kind === 'bungalow') {
    const roof = facadeBands(mark.kind);
    const along = (y - (unit.root.y - unit.h)) / Math.max(1, unit.h);
    if (roof && along < roof.roof) {
      return 'tile';
    }
    return 'stone';
  }
  const bands = facadeBands(mark.kind);
  const along = (y - (unit.root.y - unit.h)) / Math.max(1, unit.h);
  if (!bands || along > bands.found) {
    return 'brick';
  }
  if (along < bands.roof) {
    return mark.kind === 'hangar' ||
      mark.kind === 'hangarFront' ||
      mark.kind === 'hangarCorner'
      ? 'spark'
      : 'tile';
  }
  return mark.kind === 'manor' ? 'stucco' : 'plaster';
}
