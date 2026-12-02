import Phaser from 'phaser';
import { route } from './campaign/route';
import {
  grenadeBoom,
  grenadeDrop,
  grenadeFly,
  grenadeThrow,
  plaqueDrop,
  starDrop,
} from './constants';
import { loadFenceSheets, loadSandbag, loadShortFence } from './fenceSheet';
import { loadExplosion } from './explosionSheet';
import { infantryLooks } from './infantrySheet';
import { Machinegun, Shotgun, guns } from './guns';
import { soldierDead, soldierDeath } from './soldierDeath';
import { hudIcons } from './gfx/hud';
import { touchGrenade } from './gfx/touch';
import { treeBrokenAsset, treeWoodAsset } from './gfx/treeWood';
import { stairIntactAsset } from './gfx/stairSheet';
import { archIntactAsset } from './gfx/archSheet';
import { statueAssets } from './gfx/statueSheet';
import { hangarCornerIntactAsset } from './gfx/hangarCornerSheet';
import { hangarFrontIntactAsset } from './gfx/hangarFrontSheet';
import { loadCrateLook } from './gfx/crateSheet';
import { FuelBarrel, IbcBarrel } from './barrels';
import { loadJets } from './gfx/jetSheet';
import { Generators } from './gfx/generators';
import { Forklifts } from './gfx/forklifts';
import { menuSplash } from './menuSplash';
import { Aim } from './gfx/aim';
import type { FenceKind } from './types/fence';
import type { Picture } from './campaign/picture';

function fenceKindsOnRoute(): FenceKind[] {
  const kinds = new Set<FenceKind>();
  for (const level of route) {
    for (const pic of level.pictures) {
      for (const mark of pic.fences) {
        kinds.add(mark.kind);
      }
    }
  }
  return [...kinds];
}

function routePictures(pred: (pic: Picture) => boolean): boolean {
  return route.some((level) => level.pictures.some(pred));
}

/** Очередь Phaser: всё, что нужно бою по маршруту. */
export function queueGameAssets(scene: Phaser.Scene): void {
  scene.load.image(menuSplash.key, menuSplash.url);
  for (const look of infantryLooks) {
    scene.load.image(look.key, look.url);
  }
  scene.load.image(treeWoodAsset.key, treeWoodAsset.url);
  scene.load.image(treeBrokenAsset.key, treeBrokenAsset.url);
  if (routePictures((pic) => pic.stairs.length > 0)) {
    scene.load.image(stairIntactAsset.key, stairIntactAsset.url);
  }
  if (routePictures((pic) => pic.arches.length > 0)) {
    scene.load.image(archIntactAsset.key, archIntactAsset.url);
  }
  if (routePictures((pic) => pic.statues.length > 0)) {
    for (const asset of Object.values(statueAssets)) {
      scene.load.image(asset.key, asset.url);
    }
  }
  if (
    routePictures((pic) =>
      pic.houses.some((house) => house.kind === 'hangarCorner'),
    )
  ) {
    scene.load.image(hangarCornerIntactAsset.key, hangarCornerIntactAsset.url);
  }
  if (
    routePictures((pic) =>
      pic.houses.some((house) => house.kind === 'hangarFront'),
    )
  ) {
    scene.load.image(hangarFrontIntactAsset.key, hangarFrontIntactAsset.url);
  }
  if (routePictures((pic) => pic.props.some((mark) => mark.kind === 'crate'))) {
    loadCrateLook(scene, 'military');
  }
  if (
    routePictures((pic) => pic.props.some((mark) => mark.kind === 'supply'))
  ) {
    loadCrateLook(scene, 'supply');
  }
  if (routePictures((pic) => pic.jets.length > 0)) {
    loadJets(scene);
  }
  if (routePictures((pic) => pic.generators.length > 0)) {
    Generators.load(scene);
  }
  if (routePictures((pic) => pic.forklifts.length > 0)) {
    Forklifts.load(scene);
  }
  if (
    routePictures((pic) => pic.barrels.some((mark) => mark.kind === 'fuel'))
  ) {
    FuelBarrel.load(scene);
  }
  if (routePictures((pic) => pic.barrels.some((mark) => mark.kind === 'ibc'))) {
    IbcBarrel.load(scene);
  }
  scene.load.image(hudIcons.heart, hudIcons.heartUrl);
  scene.load.image(hudIcons.grenade, hudIcons.grenadeUrl);
  scene.load.image(touchGrenade.key, touchGrenade.url);
  scene.load.image(grenadeFly.key, grenadeFly.url);
  scene.load.image(grenadeDrop.key, grenadeDrop.url);
  scene.load.image(Shotgun.drop.key, Shotgun.drop.url);
  scene.load.image(Machinegun.drop.key, Machinegun.drop.url);
  scene.load.image(starDrop.key, starDrop.url);
  scene.load.image(plaqueDrop.key, plaqueDrop.url);
  scene.load.spritesheet(soldierDeath.key, soldierDeath.url, {
    frameWidth: soldierDeath.frameWidth,
    frameHeight: soldierDeath.frameHeight,
  });
  scene.load.image(soldierDead.key, soldierDead.url);
  Aim.loadHitFlash(scene);
  loadExplosion(scene);
  loadFenceSheets(scene, fenceKindsOnRoute());
  if (routePictures((pic) => pic.shorts.length > 0)) {
    loadShortFence(scene);
  }
  if (routePictures((pic) => pic.sandbags.length > 0)) {
    loadSandbag(scene);
  }
  for (const gun of Object.values(guns)) {
    scene.load.audio(gun.clipKey, gun.clipUrl);
  }
  scene.load.audio(grenadeThrow.key, grenadeThrow.url);
  scene.load.audio(grenadeBoom.key, grenadeBoom.url);
}
