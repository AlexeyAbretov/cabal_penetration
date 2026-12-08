import type Phaser from 'phaser';
import { ejectCasing } from '../casing';
import { frame, infantry, volley } from '../constants';
import { playInfantryShot } from '../gfx/shotSound';
import { flightSample, type FlightArrival, type FlightBlock } from '../hit';
import { fieldShare, soldierBodyY, type FrameLayout } from '../layout';
import {
  ensureVolleyFlightBullet,
  volleyFlightBullet,
} from '../volleyFlightBullet';
import { footOf, type Grunt } from './grunt';

export type Shot = {
  elapsed: number;
  travelMs: number;
  fromX: number;
  fromY: number;
  /**
   * Горизонталь цели в момент выстрела. Пуля её держит до прилёта.
   */
  aimX: number;
  image: Phaser.GameObjects.Image;
};

export function launchShot(
  scene: Phaser.Scene,
  grunt: Grunt,
  view: FrameLayout,
  playerX: number,
  incoming: Shot[],
): void {
  const fromY = grunt.y - grunt.h * 0.15;
  const to = { x: playerX, y: soldierBodyY(view.track) };
  const dist = Math.hypot(to.x - grunt.x, to.y - fromY);
  const span = view.width / frame.width;
  const travelMs = Math.max(
    volley.minTravelMs,
    (dist / (volley.speed * span)) * 1000,
  );
  const angle = Math.atan2(to.y - fromY, to.x - grunt.x);
  ensureVolleyFlightBullet(scene);
  const bulletScaleX = infantry.bullet.length / volleyFlightBullet.width;
  const bulletScaleY = infantry.bullet.thickness / volleyFlightBullet.height;
  const image = scene.add.image(grunt.x, fromY, volleyFlightBullet.key);
  image.setScale(bulletScaleX, bulletScaleY);
  image.setDepth(shotDepth(grunt, view));
  image.setVisible(false);
  const casingAt = {
    x: grunt.x - Math.cos(angle) * grunt.h * 0.04,
    y: fromY - Math.sin(angle) * grunt.h * 0.04,
  };
  ejectCasing(
    scene,
    casingAt.x,
    casingAt.y,
    angle,
    shotDepth(grunt, view),
    infantry.bullet.casingScale,
    1,
    'rifle',
  );
  incoming.push({
    elapsed: 0,
    travelMs,
    fromX: grunt.x,
    fromY,
    aimX: to.x,
    image,
  });
  playInfantryShot(scene);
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
function shotDepth(grunt: Grunt, view: FrameLayout): number {
  const foot = footOf(grunt);
  const share = fieldShare(view.field, grunt.x, foot);
  return 3.05 + share.ry * 0.95;
}

/**
 * Точка заморожена в момент выстрела. Пока пуля летит, она её держит.
 */
function flightEnd(view: FrameLayout, shot: Shot): { x: number; y: number } {
  return { x: shot.aimX, y: soldierBodyY(view.track) };
}
