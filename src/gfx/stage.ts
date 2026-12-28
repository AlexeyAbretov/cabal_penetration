import Phaser from 'phaser';
import type { Ground } from '../ground';
import { palette } from '../palette';
import type { FrameLayout, Rect } from '../layout';
import type { RailLayout } from '../types';
import { blit, ensureCanvas } from './blit';
import { cropOpaque, type Pix } from './pix';
import { captureArchSheet } from './archSheet';
import { captureStatueSheets } from './statueSheet';
import { captureBungalowSheets } from './bungalowSheet';
import { captureHangarCornerSheet } from './hangarCornerSheet';
import { captureHangarFrontSheet } from './hangarFrontSheet';
import { captureCrateSheet } from './crates';
import { captureStairSheet } from './stairSheet';
import { captureTreeWood } from './treeWood';
import { captureVillaSheet } from './villaSheet';
import { captureVillaBigSheet } from './villaBigSheet';

/** Облака занимают видимое небо. Центр дороги — целая клетка. */
export function panoramaSize(view: FrameLayout) {
  return {
    width: Math.ceil(view.width / 2 + (view.sideExtra ?? 0)) * 2,
    sky: Math.ceil(view.sky.height),
    earth: Math.max(256, Math.ceil(view.field.height + view.track.height)),
  };
}

/**
 * Полосы кадра снизу вверх по глубине: небо, поле, дорожка, рамка.
 * Дорожка — низ земли этой картинки. Своей заливки у неё нет.
 */
export class Stage {
  readonly sky: Phaser.GameObjects.Container;
  readonly field: Phaser.GameObjects.Container;
  readonly track: Phaser.GameObjects.Container;
  readonly hud: Phaser.GameObjects.Container;
  private readonly scene: Phaser.Scene;
  private readonly skyImage: Phaser.GameObjects.Image;
  private readonly fieldImage: Phaser.GameObjects.Image;
  private readonly trackImage: Phaser.GameObjects.Image;
  private readonly hudFill: Phaser.GameObjects.Graphics;
  private readonly flat: Phaser.GameObjects.Graphics;
  private readonly frontImage: Phaser.GameObjects.Image;
  private ground: Ground | null = null;
  private panoramaKey = '';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.sky = layer(scene, 'sky', 0);
    this.field = layer(scene, 'field', 1);
    this.track = layer(scene, 'track', 2);
    this.hud = layer(scene, 'hud', 6);
    this.skyImage = scene.add
      .image(0, 0, ensureCanvas(scene, 'band-sky'))
      .setOrigin(0, 0);
    this.fieldImage = scene.add
      .image(0, 0, ensureCanvas(scene, 'band-field'))
      .setOrigin(0, 0);
    this.trackImage = scene.add
      .image(0, 0, ensureCanvas(scene, 'band-track'))
      .setOrigin(0, 0);
    this.sky.add(this.skyImage);
    this.field.add(this.fieldImage);
    this.track.add(this.trackImage);
    this.flat = scene.add.graphics();
    this.hudFill = scene.add.graphics();
    this.hud.add(this.hudFill);
    // Не в контейнере поля: дети контейнера идут списком, глубина их не
    // сортирует,
    // а дома добавляются позже и закрыли бы крону. 1.2 — после поля (1), до
    // замаха (1.5).
    this.frontImage = scene.add
      .image(0, 0, ensureCanvas(scene, 'band-front'))
      .setOrigin(0, 0)
      .setDepth(1.2)
      .setVisible(false);
  }

  paint(view: FrameLayout, ground: Ground | null): void {
    this.ground = ground;
    if (ground) {
      this.paintGround(view, ground);
    } else {
      this.paintFlat(view);
    }
  }

  paintPanorama(view: FrameLayout, ground: Ground): void {
    if (!ground.panorama) {
      return;
    }
    this.ground = ground;
    const { width: w, sky, earth } = panoramaSize(view);
    const { height, yardWidth } = view.field;
    const key = [w, sky, earth, height, yardWidth].join('/');
    if (this.panoramaKey === key) {
      return;
    }
    this.panoramaKey = key;
    captureTreeWood(this.scene);
    const pix = ground.panorama(w, sky, earth, view.field);
    put(this.scene, this.skyImage, 'band-sky', pix, {
      x: (view.width - w) / 2,
      y: view.field.y - sky,
      width: w,
      height: pix.h,
    });
    this.fieldImage.setVisible(false);
    this.trackImage.setVisible(false);
  }

  paintHud(band: Rect): void {
    paint(this.hudFill, band, palette.hud);
  }

  /** Столбы жердей этой земли. Без своей земли столбов нет. */
  railLayout(width: number, height: number): RailLayout {
    if (this.ground) {
      return this.ground.rails(width, height);
    }
    return { left: [], right: [], fit: 1 };
  }

  private paintGround(view: FrameLayout, ground: Ground): void {
    this.flat.clear();
    captureTreeWood(this.scene);
    captureStairSheet(this.scene);
    captureArchSheet(this.scene);
    captureStatueSheets(this.scene);
    captureHangarCornerSheet(this.scene);
    captureHangarFrontSheet(this.scene);
    captureBungalowSheets(this.scene);
    captureCrateSheet(this.scene);
    captureVillaSheet(this.scene);
    captureVillaBigSheet(this.scene);
    const backdrop = ground.backdrop(
      view.sky.width,
      view.sky.height,
      view.field.height,
    );
    put(this.scene, this.skyImage, 'band-sky', backdrop, {
      x: 0,
      y: 0,
      width: view.sky.width,
      height: view.sky.height + view.field.height,
    });
    this.placeFront(
      ground.front?.(view.sky.width, view.sky.height, view.field.height) ??
        null,
    );
    this.fieldImage.setVisible(false);
    put(
      this.scene,
      this.trackImage,
      'band-track',
      ground.track(view.track.width, view.track.height, view.field.height),
      view.track,
    );
  }

  /**
   * Чужая картинка, пока у неё нет своей земли. Поле и дорожка — одна заливка.
   */
  private paintFlat(view: FrameLayout): void {
    this.skyImage.setVisible(false);
    this.fieldImage.setVisible(false);
    this.trackImage.setVisible(false);
    this.frontImage.setVisible(false);
    this.flat.clear();
    fill(this.flat, view.sky, palette.sky);
    fill(this.flat, view.field, palette.field);
    fill(this.flat, view.track, palette.field);
  }

  /**
   * Крона живого дерева. Пустой лист скрывает слой, чтобы 1-2 не оставляла
   * дерево 1-1.
   */
  private placeFront(pix: Pix | null): void {
    const box = pix ? cropOpaque(pix) : null;
    if (!box) {
      this.frontImage.setVisible(false);
      return;
    }
    put(this.scene, this.frontImage, 'band-front', box.pix, {
      x: box.x,
      y: box.y,
      width: box.pix.w,
      height: box.pix.h,
    });
  }
}

function put(
  scene: Phaser.Scene,
  image: Phaser.GameObjects.Image,
  key: string,
  pix: Pix,
  rect: Rect,
): void {
  if (pix.w < 1 || pix.h < 1) {
    return;
  }
  blit(scene, key, pix);
  image.setTexture(key);
  image.setDisplaySize(pix.w, pix.h);
  image.setPosition(rect.x, rect.y);
  image.setVisible(true);
}

function paint(
  graphics: Phaser.GameObjects.Graphics,
  rect: Rect,
  color: number,
): void {
  graphics.clear();
  fill(graphics, rect, color);
}

function fill(
  graphics: Phaser.GameObjects.Graphics,
  rect: Rect,
  color: number,
): void {
  graphics.fillStyle(color, 1);
  graphics.fillRect(rect.x, rect.y, rect.width, rect.height);
}

function layer(
  scene: Phaser.Scene,
  name: string,
  depth: number,
): Phaser.GameObjects.Container {
  const band = scene.add.container(0, 0);
  band.name = name;
  band.setDepth(depth);
  return band;
}
