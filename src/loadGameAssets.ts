import Phaser from 'phaser';
import { route } from './campaign/route';
import {
  bossThemeClips,
  mgShot,
  chinookDead,
  rotorLoop,
  enemyExplosion,
  blastSound,
  bonusAppear,
  bonusPickup,
  grenadeDrop,
  grenadeFly,
  machinegunDrop,
  grenadeThrow,
  plaqueDrop,
  bombFall,
  jetFly,
  burstSound,
  rocketShot,
  stageThemeClips,
  shotgunDrop,
  starDrop,
  gameOverSound,
  heavyShot,
  victorySound,
} from './constants';
import { loadFenceSheets } from './fenceSheet';
import { loadSandbag } from './sandbagSheet';
import { loadShortFence } from './shortFenceSheet';
import { loadExplosion } from './explosionSheet';
import { infantryLooks } from './infantrySheet';
import { btrFire, btrWalk, btrWreck } from './btrSheet';
import { chinookWalk, chinookWreck } from './chinookSheet';
import { cutterHull, cutterWreck } from './cutterSheet';
import { truckDrive, truckWreck } from './truckSheet';
import { heliFire, heliWalk } from './heliSheet';
import { boatHull, boatWreck } from './boat';
import { isBoat, isBomber, isDiver, isHelicopter } from './wave';
import { diverAssets } from './diverSheet';
import { bomberBomb } from './gfx/bomberBomb';
import { bomberSheet } from './bomberSheet';
import { tankFire, tankWalk, tankWreck } from './tankSheet';
import { heavyShellImage } from './heavyShell';
import { burstSheet } from './gfx/burst';
import { guns } from './guns';
import { soldierDead, soldierDeath } from './soldierDeath';
import { hudIcons } from './gfx/hud';
import { touchGrenade } from './gfx/touch';
import { treeBrokenAsset, treeWoodAsset } from './gfx/treeWood';
import { stairIntactAsset } from './gfx/stairSheet';
import { archIntactAsset } from './gfx/archSheet';
import { statueAssets } from './gfx/statueSheet';
import { bungalowAssets } from './gfx/bungalowSheet';
import { hangarCornerIntactAsset } from './gfx/hangarCornerSheet';
import { hangarFrontIntactAsset } from './gfx/hangarFrontSheet';
import { villaAsset } from './gfx/villaSheet';
import { villaBigAsset } from './gfx/villaBigSheet';
import { loadCrateLook } from './gfx/crates';
import { FuelBarrel, IbcBarrel, WasteBarrel } from './barrels';
import { Containers } from './containers';
import { Cranes } from './cranes';
import { DockHangars } from './dockHangars';
import { Boats } from './boats';
import { loadJets } from './gfx/jetSheet';
import { SheetMetals } from './gfx/sheetMetals';
import type { SheetMetalKind } from './gfx/sheetMetal';
import { menuSplash } from './menuSplash';
import { Aim } from './gfx/aim';
import type { FenceKind } from './types';
import { pictureMarks, type Picture } from './campaign/picture';
import {
  fieldFacadeRects,
  rectFacadeArches,
  rectFacadeHouses,
  rectFacadeStairs,
  rectFacadeStatues,
} from './gfx/fieldFacades';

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

function sheetMetalKindsOnRoute(): SheetMetalKind[] {
  const kinds = new Set<SheetMetalKind>();
  for (const level of route) {
    for (const pic of level.pictures) {
      for (const mark of pictureMarks(pic).sheetMetal) {
        kinds.add(mark.kind);
      }
    }
  }
  return [...kinds];
}

/** Очередь Phaser: всё, что нужно бою по маршруту. */
export function queueGameAssets(scene: Phaser.Scene): void {
  scene.load.image(menuSplash.key, menuSplash.url);
  for (const look of infantryLooks) {
    scene.load.image(look.key, look.url);
  }
  if (routePictures((pic) => pic.wave.some(isDiver))) {
    for (const frame of diverAssets()) {
      scene.load.image(frame.key, frame.url);
    }
  }
  for (const frame of tankWalk) {
    scene.load.image(frame.key, frame.url);
  }
  for (const frame of btrWalk) {
    scene.load.image(frame.key, frame.url);
  }
  scene.load.image(tankFire.key, tankFire.url);
  scene.load.image(btrFire.key, btrFire.url);
  scene.load.image(tankWreck.key, tankWreck.url);
  scene.load.image(btrWreck.key, btrWreck.url);
  if (routePictures((pic) => pic.wave.some(isBoat))) {
    scene.load.image(boatHull.key, boatHull.url);
    scene.load.image(boatWreck.key, boatWreck.url);
  }
  scene.load.image(heavyShellImage.key, heavyShellImage.url);
  if (routePictures((pic) => pic.wave.some(isBomber))) {
    scene.load.image(bomberSheet.key, bomberSheet.url);
    scene.load.image(bomberBomb.key, bomberBomb.url);
  }
  if (route.some((level) => level.boss?.kind === 'chinook')) {
    for (const frame of chinookWalk) {
      scene.load.image(frame.key, frame.url);
    }
    scene.load.image(chinookWreck.key, chinookWreck.url);
  }
  if (route.some((level) => level.boss?.kind === 'cutter')) {
    scene.load.image(cutterHull.key, cutterHull.url);
    scene.load.image(cutterWreck.key, cutterWreck.url);
  }
  if (route.some((level) => level.boss?.kind === 'truck')) {
    scene.load.spritesheet(truckDrive.key, truckDrive.url, {
      frameWidth: truckDrive.frameWidth,
      frameHeight: truckDrive.frameHeight,
    });
    scene.load.image(truckWreck.key, truckWreck.url);
  }
  if (routePictures((pic) => pic.wave.some(isHelicopter))) {
    scene.load.spritesheet(heliWalk.key, heliWalk.url, {
      frameWidth: heliWalk.frameWidth,
      frameHeight: heliWalk.frameHeight,
    });
    scene.load.spritesheet(heliFire.key, heliFire.url, {
      frameWidth: heliFire.frameWidth,
      frameHeight: heliFire.frameHeight,
    });
  }
  scene.load.spritesheet(burstSheet.key, burstSheet.url, {
    frameWidth: burstSheet.frameWidth,
    frameHeight: burstSheet.frameHeight,
  });
  scene.load.image(treeWoodAsset.key, treeWoodAsset.url);
  scene.load.image(treeBrokenAsset.key, treeBrokenAsset.url);
  if (routePictures((pic) => pic.id === '2-3')) {
    scene.load.image(villaAsset.key, villaAsset.url);
  }
  if (
    routePictures(
      (pic) =>
        rectFacadeStairs(fieldFacadeRects(pictureMarks(pic).fieldFacades))
          .length > 0,
    )
  ) {
    scene.load.image(stairIntactAsset.key, stairIntactAsset.url);
  }
  if (
    routePictures(
      (pic) =>
        rectFacadeArches(fieldFacadeRects(pictureMarks(pic).fieldFacades))
          .length > 0,
    )
  ) {
    scene.load.image(archIntactAsset.key, archIntactAsset.url);
  }
  if (
    routePictures(
      (pic) =>
        rectFacadeStatues(fieldFacadeRects(pictureMarks(pic).fieldFacades))
          .length > 0,
    )
  ) {
    for (const asset of Object.values(statueAssets)) {
      scene.load.image(asset.key, asset.url);
    }
  }
  if (
    routePictures((pic) =>
      rectFacadeHouses(fieldFacadeRects(pictureMarks(pic).fieldFacades)).some(
        (house) => house.kind === 'hangarCorner',
      ),
    )
  ) {
    scene.load.image(hangarCornerIntactAsset.key, hangarCornerIntactAsset.url);
  }
  if (
    routePictures((pic) =>
      rectFacadeHouses(fieldFacadeRects(pictureMarks(pic).fieldFacades)).some(
        (house) => house.kind === 'hangarFront',
      ),
    )
  ) {
    scene.load.image(hangarFrontIntactAsset.key, hangarFrontIntactAsset.url);
  }
  if (
    routePictures((pic) =>
      rectFacadeHouses(fieldFacadeRects(pictureMarks(pic).fieldFacades)).some(
        (house) => house.kind === 'bungalow',
      ),
    )
  ) {
    for (const asset of Object.values(bungalowAssets)) {
      scene.load.image(asset.key, asset.url);
    }
  }
  if (
    routePictures((pic) =>
      rectFacadeHouses(fieldFacadeRects(pictureMarks(pic).fieldFacades)).some(
        (house) => house.kind === 'villa',
      ),
    )
  ) {
    scene.load.image(villaBigAsset.key, villaBigAsset.url);
  }
  if (
    routePictures((pic) =>
      pictureMarks(pic).props.some((mark) => mark.kind === 'crate'),
    )
  ) {
    loadCrateLook(scene, 'military');
  }
  if (
    routePictures((pic) =>
      pictureMarks(pic).props.some((mark) => mark.kind === 'supply'),
    )
  ) {
    loadCrateLook(scene, 'supply');
  }
  if (routePictures((pic) => pictureMarks(pic).jets.length > 0)) {
    loadJets(scene);
  }
  const sheetKinds = sheetMetalKindsOnRoute();
  if (sheetKinds.length > 0) {
    SheetMetals.load(scene, sheetKinds);
  }
  if (
    routePictures((pic) =>
      pictureMarks(pic).barrels.some((mark) => mark.kind === 'fuel'),
    )
  ) {
    FuelBarrel.load(scene);
  }
  if (
    routePictures((pic) =>
      pictureMarks(pic).barrels.some((mark) => mark.kind === 'ibc'),
    )
  ) {
    IbcBarrel.load(scene);
  }
  if (
    routePictures((pic) =>
      pictureMarks(pic).barrels.some((mark) => mark.kind === 'waste'),
    )
  ) {
    WasteBarrel.load(scene);
  }
  if (routePictures((pic) => pictureMarks(pic).containers.length > 0)) {
    Containers.load(scene);
  }
  if (routePictures((pic) => pictureMarks(pic).cranes.length > 0)) {
    Cranes.load(scene);
  }
  if (routePictures((pic) => pictureMarks(pic).dockHangars.length > 0)) {
    DockHangars.load(scene);
  }
  if (routePictures((pic) => pictureMarks(pic).boats.length > 0)) {
    Boats.load(scene);
  }
  scene.load.image(hudIcons.heart, hudIcons.heartUrl);
  scene.load.image(hudIcons.grenade, hudIcons.grenadeUrl);
  scene.load.image(touchGrenade.key, touchGrenade.url);
  scene.load.image(grenadeFly.key, grenadeFly.url);
  scene.load.image(grenadeDrop.key, grenadeDrop.url);
  scene.load.image(shotgunDrop.key, shotgunDrop.url);
  scene.load.image(machinegunDrop.key, machinegunDrop.url);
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
  if (routePictures((pic) => pictureMarks(pic).shorts.length > 0)) {
    loadShortFence(scene);
  }
  if (routePictures((pic) => pictureMarks(pic).sandbags.length > 0)) {
    loadSandbag(scene);
  }
  for (const gun of Object.values(guns)) {
    scene.load.audio(gun.clipKey, gun.clipUrl);
  }
  scene.load.audio(grenadeThrow.key, grenadeThrow.url);
  scene.load.audio(bonusAppear.key, bonusAppear.url);
  scene.load.audio(bonusPickup.key, bonusPickup.url);
  scene.load.audio(blastSound.key, blastSound.url);
  scene.load.audio(rocketShot.key, rocketShot.url);
  scene.load.audio(bombFall.key, bombFall.url);
  scene.load.audio(jetFly.key, jetFly.url);
  scene.load.audio(burstSound.key, burstSound.url);
  scene.load.audio(heavyShot.key, heavyShot.url);
  scene.load.audio(mgShot.key, mgShot.url);
  scene.load.audio(enemyExplosion.key, enemyExplosion.url);
  scene.load.audio(chinookDead.key, chinookDead.url);
  scene.load.audio(rotorLoop.key, rotorLoop.url);
  for (const clip of stageThemeClips) {
    scene.load.audio(clip.key, clip.url);
  }
  for (const clip of bossThemeClips) {
    scene.load.audio(clip.key, clip.url);
  }
  scene.load.audio(victorySound.key, victorySound.url);
  scene.load.audio(gameOverSound.key, gameOverSound.url);
}
