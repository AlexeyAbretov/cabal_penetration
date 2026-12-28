import type Phaser from 'phaser';
import { ejectCasing } from '../casing';
import { infantry, volley } from '../constants';
import { playInfantryShot } from '../gfx/shotSound';
import { flightSample, type FlightArrival, type FlightBlock } from '../hit';
import {
  movementScale,
  fieldShare,
  soldierBodyY,
  type FrameLayout,
} from '../layout';
import {
  ensureVolleyFlightBullet,
  volleyFlightBullet,
} from '../volleyFlightBullet';
import { footOf, type Grunt } from './grunt';
import { placedCell, lookOf } from './sheet';
import {
  readBullet,
  readNum,
  readRecord,
  type BulletRow,
} from '../fieldSnapshot';

export type Shot = BulletRow & {
  depth: number;
  image: Phaser.GameObjects.Image;
};

/** Центр вспышки в клетке выстрела. Округляем края как в paint. */
export function rifleOrigin(
  grunt: Grunt,
  camera?: Phaser.Cameras.Scene2D.Camera,
) {
  const { flash, nativeHeight } = lookOf(grunt.look);
  const { w, h, left, top, stepX, stepY, source } = placedCell(grunt, camera);
  const scale = source.h / nativeHeight;
  const col = Math.floor(source.w / 2 + flash.x * scale);
  const row = Math.floor(source.h - flash.rise * scale);
  return {
    x: left + (Math.floor(((col + 0.5) * w) / source.w) + 0.5) * stepX,
    y: top + (Math.floor(((row + 0.5) * h) / source.h) + 0.5) * stepY,
  };
}

export function launchShot(
  scene: Phaser.Scene,
  grunt: Grunt,
  view: FrameLayout,
  playerX: number,
  incoming: Shot[],
): void {
  const origin = rifleOrigin(
    grunt,
    view.field.projected ? scene.cameras.main : undefined,
  );
  launchRifle(
    scene,
    origin.x,
    origin.y,
    footOf(grunt),
    grunt.h * 0.04,
    view,
    playerX,
    incoming,
  );
}

/**
 * Пуля пехоты из точки. soleY — глубина стрелка, не высота дула.
 * Её же берёт водолаз: ствол у кромки воды.
 */
export function launchRifle(
  scene: Phaser.Scene,
  fromX: number,
  fromY: number,
  soleY: number,
  casing: number,
  view: FrameLayout,
  playerX: number,
  incoming: Shot[],
): void {
  const to = { x: playerX, y: soldierBodyY(view.track) };
  const dist = Math.hypot(to.x - fromX, to.y - fromY);
  const span = movementScale(view);
  const travelMs = Math.max(
    volley.minTravelMs,
    (dist / (volley.speed * span)) * 1000,
  );
  const angle = Math.atan2(to.y - fromY, to.x - fromX);
  const depth = shotDepth(fromX, soleY, view);
  const image = bulletImage(scene, fromX, fromY, depth);
  ejectCasing(
    scene,
    fromX - Math.cos(angle) * casing,
    fromY - Math.sin(angle) * casing,
    angle,
    depth,
    infantry.bullet.casingScale,
    1,
    'rifle',
  );
  incoming.push({
    elapsed: 0,
    travelMs,
    fromX,
    fromY,
    aimX: to.x,
    aimY: to.y,
    depth,
    image,
  });
  playInfantryShot(scene);
}

function bulletImage(
  scene: Phaser.Scene,
  fromX: number,
  fromY: number,
  depth: number,
) {
  ensureVolleyFlightBullet(scene);
  const bulletScaleX = infantry.bullet.length / volleyFlightBullet.width;
  const bulletScaleY = infantry.bullet.thickness / volleyFlightBullet.height;
  const image = scene.add.image(fromX, fromY, volleyFlightBullet.key);
  image.setScale(bulletScaleX, bulletScaleY);
  image.setDepth(depth);
  image.setVisible(false);
  return image;
}

export function recallShots(scene: Phaser.Scene, data: unknown): Shot[] {
  const shots: Shot[] = [];
  if (!Array.isArray(data)) {
    return shots;
  }
  for (const item of data) {
    const row = readBullet(item);
    const depth = readNum(readRecord(item)?.depth);
    if (row && depth !== null) {
      shots.push({
        ...row,
        depth,
        image: bulletImage(scene, row.fromX, row.fromY, depth),
      });
    }
  }
  return shots;
}

export function clearShots(incoming: Shot[]): void {
  for (const shot of incoming) {
    shot.image.destroy();
  }
  incoming.length = 0;
}

export function arriveShots(
  incoming: readonly Shot[],
  delta: number,
  view: FrameLayout,
  blocks: readonly FlightBlock[],
): { pending: Shot[]; landed: FlightArrival[] } {
  const landed: FlightArrival[] = [];
  const pending: Shot[] = [];
  for (const shot of incoming) {
    shot.elapsed += delta;
    const to = flightEnd(view, shot);
    const pose = flightSample(
      shot.fromX,
      shot.fromY,
      to.x,
      to.y,
      shot.elapsed,
      shot.travelMs,
      blocks,
    );
    if (!pose.arrived) {
      pending.push(shot);
    } else {
      shot.image.destroy();
      landed.push(pose);
    }
  }
  return { pending, landed };
}

export function drawShots(
  incoming: readonly Shot[],
  view: FrameLayout,
  blocks: readonly FlightBlock[],
): void {
  for (const shot of incoming) {
    const to = flightEnd(view, shot);
    const pose = flightSample(
      shot.fromX,
      shot.fromY,
      to.x,
      to.y,
      shot.elapsed,
      shot.travelMs,
      blocks,
    );
    const angle = Math.atan2(to.y - shot.fromY, to.x - shot.fromX);
    shot.image.setPosition(pose.x, pose.y);
    shot.image.setRotation(angle + Math.PI);
    shot.image.setVisible(true);
  }
}

/** Пуля и гильза сидят на глубине бойца, не поверх ближнего забора. */
function shotDepth(x: number, soleY: number, view: FrameLayout): number {
  const share = fieldShare(view.field, x, soleY);
  return 3.05 + share.ry * 0.95;
}

/**
 * Точка заморожена в момент выстрела. Пока пуля летит, она её держит.
 */
function flightEnd(view: FrameLayout, shot: Shot): { x: number; y: number } {
  return {
    x: shot.aimX,
    y: view.field.projected ? shot.aimY : soldierBodyY(view.track),
  };
}
