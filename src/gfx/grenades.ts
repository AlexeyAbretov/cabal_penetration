import Phaser from 'phaser';
import {
  arcPoint,
  centerBox,
  distanceToSegment,
  rectsOverlap,
  type HitBox,
} from '../hit';
import {
  blastSound,
  grenade,
  grenadeFly,
  grenadeThrow,
  waterBlast,
} from '../constants';
import { effectLoudness } from '../soundVolume';
import { palette } from '../palette';
import {
  blastSheet,
  grenadeLandBlastSheet,
  waterBlastSheet,
  type BlastSheet,
} from '../explosionSheet';
import { fieldScale, fitScale, type FrameLayout } from '../layout';
import type { Sparks } from './sparks';
import { WaterFountains } from './waterFountain';
import { readFlight, type GrenadeRow } from '../fieldSnapshot';

type Grenade = GrenadeRow & {
  alive: boolean;
  tween: Phaser.Tweens.Tween | null;
  sprite: Phaser.GameObjects.Image | null;
};

type Throw = {
  paused: boolean;
  rolling: boolean;
  from: { x: number; y: number };
  aimX: number;
  aimY: number;
};

type Blast = {
  sprite: Phaser.GameObjects.Sprite;
  life: number;
  sheet: BlastSheet;
};

/**
 * Одна граната за нажатие. В воздухе видна сама граната. Число запаса рисует
 * рамка.
 */
export class Grenades {
  private stock: number = grenade.stock;
  private grenades: Grenade[] = [];
  private blasts: Blast[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly sparks: Sparks;
  private boom: ((x: number, y: number) => void) | null = null;
  private groundProbe: ((x: number, y: number) => boolean) | null = null;
  private waterProbe: ((x: number, y: number) => boolean) | null = null;
  private splashScale: ((x: number, y: number) => number) | null = null;
  private readonly fountains = new WaterFountains();

  constructor(scene: Phaser.Scene, sparks: Sparks) {
    this.scene = scene;
    this.sparks = sparks;
  }

  bind(view: FrameLayout): void {
    this.view = view;
  }

  count(): number {
    return this.stock;
  }

  /** В старом формате полёт возвращался в запас. */
  flying(): number {
    let n = 0;
    for (const item of this.grenades) {
      if (item.alive) {
        n += 1;
      }
    }
    return n;
  }

  /**
   * Заход приносит запас с прошлой картинки. Между сценами гранаты не
   * сбрасываются.
   */
  setStock(stock: number): void {
    this.stock = Math.max(0, Math.floor(stock));
  }

  /** Пачка с дороги прибавляется к запасу. Потолка нет. */
  add(count: number): void {
    if (count <= 0) {
      return;
    }
    this.stock += count;
  }

  /** Разрыв в точке падения. Сбитая в воздухе граната землю не бьёт. */
  onLand(boom: (x: number, y: number) => void): void {
    this.boom = boom;
  }

  /** true — голая земля, вспышка с земли; иначе — круг в воздухе. */
  setGroundProbe(probe: (x: number, y: number) => boolean): void {
    this.groundProbe = probe;
  }

  /** true — море или пруд. Тогда играет фонтан, не вспышка. */
  setWaterProbe(probe: (x: number, y: number) => boolean): void {
    this.waterProbe = probe;
  }

  /** Множитель фонтана. Нет пробы — полный размер. */
  setSplashScale(probe: (x: number, y: number) => number): void {
    this.splashScale = probe;
  }

  /** Кадры разрыва. На паузе и на экране смерти сцена этот шаг не зовёт. */
  step(delta: number): void {
    this.fountains.step(delta);
    this.blasts = this.blasts.filter((blast) => {
      blast.life += delta;
      const frameMs = blast.sheet.frameMs;
      const frames = blast.sheet.frames;
      const frame = Math.floor(blast.life / frameMs);
      if (frame >= frames) {
        blast.sprite.destroy();
        return false;
      }
      blast.sprite.setFrame(frame);
      return true;
    });
  }

  throw(args: Throw): void {
    const view = this.view;
    if (args.paused || args.rolling || this.stock <= 0 || !view) {
      return;
    }
    this.stock -= 1;
    this.playThrow();

    const from = args.from;
    const lift = Math.min(
      grenade.arcLift,
      Math.max(48, view.field.height * 0.45),
    );
    this.fly({
      t: 0,
      fromX: from.x,
      fromY: from.y,
      toX: args.aimX,
      toY: args.aimY,
      ctrlX: (from.x + args.aimX) / 2,
      ctrlY: Math.max(view.sky.y + 8, Math.min(from.y, args.aimY) - lift),
    });
  }

  note(): GrenadeRow[] {
    return this.grenades.map(({ fromX, fromY, ctrlX, ctrlY, toX, toY, t }) => ({
      fromX,
      fromY,
      ctrlX,
      ctrlY,
      toX,
      toY,
      t,
    }));
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    for (const row of data) {
      const path = readFlight(row, [
        'fromX',
        'fromY',
        'ctrlX',
        'ctrlY',
        'toX',
        'toY',
        't',
      ]);
      if (path && path.t >= 0 && path.t <= 1) {
        this.fly(path);
      }
    }
  }

  private fly(path: GrenadeRow): void {
    const item: Grenade = {
      ...path,
      alive: true,
      tween: null,
      sprite: this.flySprite(path.fromX, path.fromY),
    };
    item.tween = this.scene.tweens.add({
      targets: item,
      t: 1,
      duration: grenade.flightMs * (1 - path.t),
      onComplete: () => this.land(item),
    });
    this.grenades.push(item);
  }

  /** Гранаты, чьё тело попало в квадрат креста. Широкий крест снимает пачку. */
  sweep(box: HitBox): boolean {
    let hit = false;
    for (const item of [...this.grenades]) {
      if (!item.alive) {
        continue;
      }
      if (item.t < grenade.armT || item.t > grenade.lateT) {
        continue;
      }
      const point = this.point(item);
      if (
        !rectsOverlap(
          box,
          centerBox(point.x, point.y, grenade.body, grenade.body),
        )
      ) {
        continue;
      }
      this.pop(item);
      hit = true;
    }
    return hit;
  }

  /**
   * Прямая на точку прицела сбивает гранату в середине дуги.
   * У ствола и у самой точки своя очередь её не съедает: дуга там совпадает с
   * лучом.
   */
  intercept(fromX: number, fromY: number, aimX: number, aimY: number): boolean {
    let hit: Grenade | null = null;
    let nearest = Infinity;
    for (const item of this.grenades) {
      if (!item.alive) {
        continue;
      }
      if (item.t < grenade.armT || item.t > grenade.lateT) {
        continue;
      }
      const point = this.point(item);
      const aimed =
        Math.hypot(aimX - point.x, aimY - point.y) <= grenade.aimRadius;
      const along = distanceToSegment(
        point.x,
        point.y,
        fromX,
        fromY,
        aimX,
        aimY,
      );
      if (
        (!aimed && along.distance > grenade.hitRadius) ||
        along.t >= nearest
      ) {
        continue;
      }
      nearest = along.t;
      hit = item;
    }
    if (!hit) {
      return false;
    }
    this.pop(hit);
    return true;
  }

  draw(gfx: Phaser.GameObjects.Graphics): void {
    for (const item of this.grenades) {
      if (!item.alive) {
        continue;
      }
      const body = this.point(item);
      if (item.sprite) {
        this.spin(item, body);
        continue;
      }
      const size = grenade.body;
      gfx.fillStyle(palette.grenade, 1);
      gfx.fillRect(
        Math.round(body.x - size / 2),
        Math.round(body.y - size / 2),
        size,
        size,
      );
      gfx.fillStyle(palette.grenadeArc, 1);
      gfx.fillRect(Math.round(body.x - 1), Math.round(body.y - size / 2), 2, 2);
    }
    this.fountains.draw(gfx);
  }

  private land(item: Grenade): void {
    if (!item.alive) {
      return;
    }
    item.alive = false;
    this.drop(item);
    this.blast(item.toX, item.toY);
    this.boom?.(item.toX, item.toY);
  }

  /**
   * Край рисунка — один и тот же радиус у обоих роликов. Осколки после пика
   * чуть выходят за него.
   */
  private blast(x: number, y: number): void {
    const view = this.view;
    const openGround =
      this.groundProbe?.(x, y) ?? (view !== null ? y >= view.field.y : true);
    const onWater = this.waterProbe?.(x, y) ?? false;
    const splash = onWater ? (this.splashScale?.(x, y) ?? 1) : 1;
    if (onWater && waterBlast === 'code') {
      this.fountains.add(x, y, splash);
      this.playBoom();
      return;
    }
    let sheet: BlastSheet;
    if (onWater) {
      sheet = waterBlastSheet;
    } else if (view !== null) {
      sheet = grenadeLandBlastSheet(openGround);
    } else {
      sheet = blastSheet();
    }
    const sprite = this.scene.add
      .sprite(x, y, sheet.key, 0)
      .setOrigin(sheet.originX, sheet.originY)
      .setScale(sheet.scale * splash)
      .setDepth(4.4);
    this.blasts.push({ sprite, life: 0, sheet });
    this.playBoom();
  }

  /** Один бросок — одна запись. Две гранаты подряд звучат вместе. */
  private playThrow(): void {
    if (!this.scene.cache.audio.exists(grenadeThrow.key)) {
      return;
    }
    this.scene.sound.play(grenadeThrow.key, {
      volume: effectLoudness(grenadeThrow.key, grenadeThrow.volume),
    });
  }

  /** Один разрыв — одна запись. Две гранаты рядом звучат вместе. */
  private playBoom(): void {
    if (!this.scene.cache.audio.exists(blastSound.key)) {
      return;
    }
    this.scene.sound.play(blastSound.key, {
      volume: effectLoudness(blastSound.key, blastSound.volume),
    });
  }

  private pop(item: Grenade): void {
    if (!item.alive) {
      return;
    }
    const point = this.point(item);
    item.alive = false;
    item.tween?.stop();
    this.drop(item);
    this.sparks.add(point.x, point.y, grenade.explodeMs * 0.7, 'pop');
  }

  private drop(item: Grenade): void {
    item.sprite?.destroy();
    item.sprite = null;
    this.grenades = this.grenades.filter((other) => other !== item);
  }

  /** Картинка вместо квадрата. Нет файла — остаётся прямоугольник в draw. */
  private flySprite(x: number, y: number): Phaser.GameObjects.Image | null {
    if (!this.scene.textures.exists(grenadeFly.key)) {
      return null;
    }
    return this.scene.add
      .image(x, y, grenadeFly.key)
      .setOrigin(0.5, 0.5)
      .setDepth(4.7)
      .setScale(this.flyScale(y));
  }

  /** Крутится в сторону броска. У горизонта мельче, у дорожки крупнее. */
  private spin(item: Grenade, body: { x: number; y: number }): void {
    const sprite = item.sprite;
    if (!sprite) {
      return;
    }
    const dir = item.toX >= item.fromX ? 1 : -1;
    sprite
      .setPosition(body.x, body.y)
      .setScale(this.flyScale(body.y))
      .setRotation(dir * item.t * Math.PI * 2 * grenadeFly.turns);
  }

  private flyScale(y: number): number {
    const view = this.view;
    const fit = view ? fieldScale(y, view.field) * fitScale(view.field) : 1;
    return (grenadeFly.display / grenadeFly.frame) * fit;
  }

  private point(item: Grenade): { x: number; y: number } {
    return arcPoint(
      item.t,
      item.fromX,
      item.fromY,
      item.ctrlX,
      item.ctrlY,
      item.toX,
      item.toY,
    );
  }
}
