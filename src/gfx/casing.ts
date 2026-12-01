// Гильза выстрела. Автомат — латунь; дробовик — донышко и красный корпус.
// Вылетает вверх и назад от ствола, крутится и гаснет в воздухе.
// На паузе стоит вместе со сценой: вспышка в это время тоже стоит.

import Phaser from 'phaser';
import { type CasingKind } from '../guns/types';

const casingFit = 1.5;
const gravity = 1200;
/** Между дулом 4.4 и языком 4.6, чуть выше спрайта солдата. */
export const casingDepth = 4.55;

type Flight = {
  image: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  spin: number;
  gravity: number;
  age: number;
  lifeMs: number;
};

const flights = new WeakMap<Phaser.Scene, Flight[]>();

type CasingArt = { key: string; w: number; h: number };

const art: Record<CasingKind, CasingArt> = {
  rifle: { key: 'spent-casing', w: 8, h: 4 },
  shell: { key: 'spent-casing-shotgun', w: 8, h: 4 },
};

// travel — угол выстрела: 0 вправо. heft — тяжесть дуги: 1 у пули.
export function ejectCasing(
  scene: Phaser.Scene,
  x: number,
  y: number,
  travel: number,
  depth: number,
  scale: number,
  heft: number,
  kind: CasingKind,
): void {
  ensureCasing(scene, kind);
  const sheet = art[kind];
  const image = scene.add.image(x, y, sheet.key);
  image.setDepth(depth + 0.05);
  image.setScale(scale * casingFit);
  image.setRotation(Phaser.Math.FloatBetween(0, Math.PI * 2));
  const launch = toss(travel, heft);
  flightsOf(scene).push({
    image,
    vx: launch.vx,
    vy: launch.vy,
    spin: launch.spin,
    gravity: launch.gravity,
    age: 0,
    lifeMs: Phaser.Math.Between(460, 620) * heft,
  });
}

function flightsOf(scene: Phaser.Scene): Flight[] {
  const existing = flights.get(scene);
  if (existing) {
    return existing;
  }
  const bag: Flight[] = [];
  flights.set(scene, bag);
  const onUpdate = (_time: number, delta: number) => step(scene, bag, delta);
  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
    for (const flight of bag) {
      if (flight.image.active) {
        flight.image.destroy();
      }
    }
    bag.length = 0;
    flights.delete(scene);
  });
  return bag;
}

function step(scene: Phaser.Scene, bag: Flight[], delta: number): void {
  if (scene.time.paused) {
    return;
  }
  const dt = Math.min(delta, 64) / 1000;
  const ms = dt * 1000;
  for (let i = bag.length - 1; i >= 0; i -= 1) {
    const flight = bag[i];
    if (!flight || !flight.image.active) {
      bag.splice(i, 1);
      continue;
    }
    flight.age += ms;
    if (flight.age >= flight.lifeMs) {
      flight.image.destroy();
      bag.splice(i, 1);
      continue;
    }
    flight.vy += flight.gravity * dt;
    flight.image.x += flight.vx * dt;
    flight.image.y += flight.vy * dt;
    flight.image.rotation += flight.spin * dt;
    const left = flight.lifeMs - flight.age;
    if (left < 180) {
      flight.image.setAlpha(left / 180);
    }
  }
}

function toss(
  travel: number,
  heft: number,
): { vx: number; vy: number; spin: number; gravity: number } {
  const pace = 1 / heft;
  const up = Phaser.Math.FloatBetween(280, 420) * pace;
  const back = Phaser.Math.FloatBetween(60, 150) * pace;
  const sky = skyward(travel);
  const ux = sky.x;
  const uy = sky.y;
  const bx = -Math.cos(travel);
  const by = -Math.sin(travel);
  const vx = ux * up + bx * back;
  const vy = uy * up + by * back;
  const fan = Phaser.Math.FloatBetween(-0.4, 0.4) / heft;
  const cos = Math.cos(fan);
  const sin = Math.sin(fan);
  return {
    vx: vx * cos - vy * sin,
    vy: vx * sin + vy * cos,
    spin:
      Phaser.Math.FloatBetween(10, 18) *
      (Phaser.Math.Between(0, 1) === 0 ? -1 : 1) *
      pace,
    gravity: gravity * pace,
  };
}

function skyward(travel: number): { x: number; y: number } {
  const a = { x: -Math.sin(travel), y: Math.cos(travel) };
  const b = { x: -a.x, y: -a.y };
  return a.y <= b.y ? a : b;
}

function ensureCasing(scene: Phaser.Scene, kind: CasingKind): void {
  const sheet = art[kind];
  if (scene.textures.exists(sheet.key)) {
    return;
  }
  const { w, h } = sheet;
  bake(scene, sheet.key, w, h, (g) => {
    if (kind === 'shell') {
      drawShotgunHull(g, w, h);
      return;
    }
    drawRifleBrass(g, w, h);
  });
  scene.textures.get(sheet.key).setFilter(Phaser.Textures.FilterMode.LINEAR);
}

function drawRifleBrass(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
): void {
  g.fillStyle(0x4a3014, 1);
  g.fillRect(0, 0, w, h);
  g.fillStyle(0xc48a32, 1);
  g.fillRect(1, 1, w - 2, h - 2);
  g.fillStyle(0xf0d090, 1);
  g.fillRect(1, 1, w - 3, 1);
  g.fillStyle(0x6a4018, 1);
  g.fillRect(w - 2, 0, 2, h);
}

/** Дробовой патрон: латунное донышще треть длины, красный корпус, закрай. */
function drawShotgunHull(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
): void {
  const brassW = 3;
  const hullX = brassW;
  const hullW = w - brassW - 1;
  g.fillStyle(0x2a1810, 1);
  g.fillRect(0, 0, w, h);
  g.fillStyle(0xb88828, 1);
  g.fillRect(0, 0, brassW, h);
  g.fillStyle(0x6a4818, 1);
  g.fillRect(0, h - 1, brassW + 1, 1);
  g.fillStyle(0xecd070, 1);
  g.fillRect(1, 1, brassW - 1, 1);
  g.fillStyle(0x8a6020, 1);
  g.fillRect(brassW - 1, 0, 1, h);
  g.fillStyle(0xc01828, 1);
  g.fillRect(hullX, 0, hullW, h);
  g.fillStyle(0xe83040, 1);
  g.fillRect(hullX + 1, 1, hullW - 2, 1);
  g.fillStyle(0x901018, 1);
  g.fillRect(hullX, h - 1, hullW, 1);
  g.fillStyle(0x701018, 1);
  g.fillRect(w - 1, 0, 1, h);
  g.fillStyle(0xa01020, 1);
  g.fillRect(w - 2, 1, 1, 1);
  g.fillRect(w - 2, h - 2, 1, 1);
  g.fillStyle(0x580810, 1);
  g.fillRect(w - 2, 2, 1, h - 4);
}

function bake(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (g: Phaser.GameObjects.Graphics) => void,
): void {
  const g = scene.add.graphics();
  draw(g);
  g.generateTexture(key, width, height);
  g.destroy();
}
