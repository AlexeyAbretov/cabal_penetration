import { aimBounds, frameLayout } from '../../layout';
import { gameRuntime } from '../../runtime';
import { cssViewportSize } from '../../mobile-landscape';
import { localX, unit, villageView } from '../../world/village';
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

export function layoutPlayRun(run: PlayRun): void {
  const width = Math.floor(run.scene.scale.gameSize.width);
  const height = Math.floor(run.scene.scale.gameSize.height);
  run.scene.cameras.resize(width, height);
  const projected = gameRuntime().projectedVillage;
  run.view = projected ? villageView : frameLayout(width, height);
  const box = cssViewportSize();
  const frame =
    projected && box.width > 0 && box.height > 0
      ? windowFrame(box.width, box.height, rangeDetail())
      : null;
  const w = frame ? frame.visibleWidth / unit : width;
  const h = frame ? frame.visibleHeight / unit : height;
  const left = frame ? localX(frame.left) : 0;
  const top = frame ? frame.top / unit : 0;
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
    run.stage.paintPanorama(run.view, ground, w, h);
    if (run.seated) {
      return;
    }
  } else {
    run.stage.paint(run.view, ground ?? null);
  }
  run.soldier.bind(run.view);
  run.grenades.bind(run.view);
  breakableLayout(run.fieldForLayout, run.view);
  run.hostiles.bind(run.view);
  run.fences.sync(run.view);
  placeSoldier(run);
  const pointer = run.controls.pointer;
  if (pointer) {
    moveAim(run, pointer.x, pointer.y);
  } else {
    const field = run.view.field;
    moveAim(run, field.x + field.width / 2, field.y + field.height / 2);
  }
  drawBattle(run);
}

export function placeSoldier(run: PlayRun): void {
  run.soldier.place();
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
  run.fences.sync(run.view);
  run.drops.draw(run.view);
  run.soldier.draw();
  run.hostiles.drawBullets(gfx, run.view, run.fences.blocks());
  run.grenades.draw(gfx);
  run.fxGfx.clear();
  run.sparks.draw(run.fxGfx);
  run.debris.draw();
  breakableDraw(run.fieldForDraw);
}
