import { aimBounds, frameLayout } from '../../layout';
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
  run.view = frameLayout(width, height);
  run.stage.paint(run.view, run.picture.ground ?? null);
  run.soldier.bind(run.view);
  run.grenades.bind(run.view);
  breakableLayout(run.fieldForLayout, run.view);
  run.hostiles.bind(run.view);
  run.fences.sync(run.view);
  placeSoldier(run);
  run.controls.setFrame(width, height, aimBounds(run.view), run.view.hud.y);
  const pointer = run.controls.pointer;
  if (pointer) {
    moveAim(run, pointer.x, pointer.y);
  } else {
    const field = run.view.field;
    moveAim(run, field.x + field.width / 2, field.y + field.height / 2);
  }
  run.hud.draw(run.view, width, height);
  run.victoryText.setPosition(width / 2, run.view.hud.y / 2);
  run.victoryText.setFontSize(
    `${Math.max(48, Math.round(run.view.hud.y * 0.12))}px`,
  );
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
