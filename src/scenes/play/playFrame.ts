import { aimBounds, frameLayout } from '../../layout';
import { frame as legacyFrame } from '../../constants';
import { gameRuntime } from '../../runtime';
import { cssViewportSize } from '../../mobile-landscape';
import { localX, unit, villageFrame } from '../../world/village';
import { windowFrame, rangeDetail } from '../../world/window';
import type { Cover } from '../../cover';
import {
  breakableDraw,
  breakableLayout,
  breakableShields,
  wireFieldHosts,
} from '../../breakable';
import type { PlayRun } from './PlayRun';
import { moveAim } from './playAim';

export function wireFieldBreakables(run: PlayRun): void {
  const wired = wireFieldHosts({
    props: run.props,
    shorts: run.shorts,
    bags: run.bags,
    rails: run.rails,
    barrels: run.barrels,
    containers: run.containers,
    cranes: run.cranes,
    dockHangars: run.dockHangars,
    boats: run.boats,
    trees: run.trees,
    pickets: run.pickets,
    stakes: run.stakes,
    fieldFacades: run.fieldFacades,
    rocks: run.rocks,
    ruins: run.ruins,
    townSigns: run.townSigns,
    jets: run.jets,
    sheetMetal: run.sheetMetal,
  });
  run.fieldForShots = wired.forShots;
  run.fieldForCover = wired.forCover;
  run.fieldForStep = wired.forStep;
  run.fieldForLayout = wired.forLayout;
  run.fieldForDraw = wired.forDraw;
  run.fieldKeepSlots = wired.keepSlots;
}

/** Выбор стартовой позиции происходит до первого рисунка и только один раз. */
export function createPlayFrame(run: PlayRun): void {
  layoutWindow(run);
  bindField(run);
  if (run.kept) {
    run.soldier.standShare(run.kept.ratio, run.kept.kneel && !run.down);
  } else {
    const start = run.fences.opening(run.view);
    if (start !== null) {
      run.soldier.standAt(start);
    }
  }
  placeAndDraw(run);
}

/** В Г+ размеры двора меняются по ширине или по глубине поля. */
export function layoutPlayRun(run: PlayRun): void {
  const previous = run.view.field;
  layoutWindow(run);
  if (run.view.track.projected && previous.height === run.view.field.height) {
    if (previous.yardWidth !== run.view.field.yardWidth) {
      breakableLayout(run.fieldForLayout, run.view);
      placeAndDraw(run);
      return;
    }
    run.soldier.place();
    run.soldier.draw();
    run.fences.draw(run.view);
    const point = run.controls.pointer;
    if (point) {
      moveAim(run, point.x, point.y);
    }
    return;
  }
  bindField(run);
  placeAndDraw(run);
}

function layoutWindow(run: PlayRun): void {
  const width = Math.floor(run.scene.scale.gameSize.width);
  const height = Math.floor(run.scene.scale.gameSize.height);
  run.scene.cameras.resize(width, height);
  const { projectedVillage: projected, isRange, motion11 } = gameRuntime();
  const box = cssViewportSize();
  const frame =
    projected && box.width > 0 && box.height > 0
      ? windowFrame(box.width, box.height, rangeDetail())
      : null;
  const w = frame ? frame.visibleWidth / unit : width;
  const h = frame ? frame.visibleHeight / unit : height;
  const left = frame ? localX(frame.left) : 0;
  const top = frame ? frame.top / unit : 0;
  run.view = projected
    ? villageFrame(w, run.picture.fences, motion11, top)
    : frameLayout(width, height);
  if (!projected && isRange && run.picture.id === '1-1') {
    run.view.track.worldWidth = legacyFrame.width;
  }
  run.soldier.bind(run.view);
  run.fences.bind(run.view);
  const camera = run.scene.cameras.main;
  camera
    .setZoom(width / w, height / h)
    .setScroll(left + (w - width) / 2, top + (h - height) / 2);
  if (projected) {
    camera.setRoundPixels(false);
  }
  const hud = { ...run.view.hud, width: w, y: h - run.view.hud.height };
  run.stage.hud.setPosition(left, top);
  run.stage.paintHud(hud);
  run.hud.draw(hud, w, h);
  run.victoryText.setPosition(left + w / 2, top + hud.y / 2);
  run.victoryText.setFontSize(`${Math.max(48, Math.round(hud.y * 0.12))}px`);
  run.controls.setFrame(w, h, aimBounds(run.view), top + hud.y, left, top);
  const ground = run.picture.ground;
  if (ground?.panorama) {
    run.stage.paintPanorama(run.view, ground);
  } else {
    run.stage.paint(run.view, ground ?? null);
  }
}

function bindField(run: PlayRun): void {
  run.grenades.bind(run.view);
  breakableLayout(run.fieldForLayout, run.view);
  run.hostiles.bind(run.view);
}

function placeAndDraw(run: PlayRun): void {
  run.soldier.place();
  const field = run.view.field;
  const pointer = run.controls.pointer;
  moveAim(
    run,
    pointer?.x ?? field.x + field.width / 2,
    pointer?.y ?? field.y + field.height / 2,
  );
  drawBattle(run);
}

export function covers(run: PlayRun): Cover[] {
  return breakableShields(run.fieldForCover);
}

export function drawBattle(run: PlayRun): void {
  if (!run.view) {
    return;
  }
  const gfx = run.battleGfx;
  gfx.clear();
  run.hostiles.draw(covers(run));
  run.fences.draw(run.view);
  run.drops.draw(run.view);
  run.soldier.draw();
  run.hostiles.drawBullets(gfx, run.view, run.fences.blocks());
  run.grenades.draw(gfx);
  run.fxGfx.clear();
  run.sparks.draw(run.fxGfx);
  run.debris.draw();
  breakableDraw(run.fieldForDraw);
}
