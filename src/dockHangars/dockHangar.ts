import Phaser from 'phaser';
import type { Rect } from '../layout';
import { belowHorizon, fieldScale, fitScale } from '../layout';
import { hangar, house } from '../constants';
import { blit } from '../gfx/blit';
import { orderByFoot } from '../gfx/fieldOrder';
import { drawHangarRemains, scarLikeHangar } from '../gfx/buildings';
import { Pix } from '../gfx/pix';
import type { RuinFire } from '../gfx/ruinFire';
import type { Skin } from '../gfx/skin';
import { woundStage } from '../gfx/woundStage';
import {
  barrelBlast,
  barrelFace,
  barrelShield,
  breakAt,
  takeLife,
  type BarrelPose,
} from '../barrels';

/** 0 — как на листе, бок справа. 180 — зеркало, бок слева. */
export type DockHangarYaw = 0 | 180;

/**
 * Портовый ангар. Глубина уменьшает лист.
 * Трещины тремя стадиями от оставшейся жизни, как ангар 1-3.
 * Искры в точке удара. Четыре гранаты игрока роняют.
 * Чужая пуля, ракета и разрыв ангар не берут.
 * Слом как у ангара на поле: лист уходит вниз, пыль у подошвы.
 * Снизу остаётся остов, на нём огонь.
 * С firm пуля и граната не берут, бонус не роняет. Пехоту закрывает.
 */
export type DockHangarMark = {
  /** Середина, доля ширины поля. */
  x: number;
  /**
   * Без horizon: середина, 0 дальний край поля, 1 у дорожки.
   * С horizon: подошва, доля опорного поля вниз от горизонта.
   */
  y: number;
  /** Сдвиг середины от x. Пиксели листа, до масштаба глубины. */
  dx?: number;
  /** Подошва на линии горизонта. */
  horizon?: boolean;
  /**
   * Пиксели у дорожки. Нет — размер листа.
   * Задана одна сторона — вторая держит пропорцию листа.
   * Глубина уменьшает и заданный размер.
   */
  w?: number;
  /** Пиксели у дорожки. Пара к w. */
  h?: number;
  /**
   * Попаданий очереди игрока до слома. Нет — шестнадцать.
   * Трещины — от оставшейся жизни, как у ангара 1-3.
   * Четыре гранаты игрока роняют. С firm не действует.
   * Чужая пуля и разрыв не считаются.
   */
  hp?: number;
  /**
   * Не ломается. Пуля и граната не берут, бонус не роняет.
   * Пехоту закрывает.
   */
  firm?: true;
  /**
   * false — прямая подошва, земля кромку не закрывает.
   * Нет — сглаживание, как у ящика.
   */
  smooth?: false;
  /** Очки в момент слома. Нет — номинал ангара. */
  score?: number;
  /**
   * Разворот на 180. Лист зеркалится: полоска бока слева.
   * Нет — как нарисован, полоска бока справа.
   */
  yaw?: DockHangarYaw;
};

/** Пуля и граната ангар не берут. */
export function firmDockHangar(mark: DockHangarMark): boolean {
  return mark.firm === true;
}

/** Строка одного ангара. Трещины считаются от hp. */
export type DockHangarRow = {
  hp: number;
  whole: boolean;
};

export type DockHangarFx = {
  onBreak: (score: number, rx: number, ry: number) => void;
  /** Искра в точке удара. heavy — этот удар ломает лист. */
  spark: (x: number, y: number, heavy: boolean) => void;
  /** Пыль у подошвы, пока лист оседает. */
  dust: (left: number, right: number, bottom: number, width: number) => void;
  fire: RuinFire;
};

type HangarPhase = 'up' | 'collapse' | 'scrap';

type Sheet = { readonly key: string; readonly url: string };

const SHEET: Sheet = {
  key: 'dock-hangar',
  url: 'assets/dock-hangars/hangar.png',
};

/** Жизней очереди до слома. Четыре гранаты роняют. */
const HITS = 16;
/** Очки, если марка не задала свои. */
const SCORE = 2000;
/** Покачивание, как у фасада дома. */
const WOBBLE = 0.018;

export function loadDockHangarSheet(scene: Phaser.Scene): void {
  scene.load.image(SHEET.key, SHEET.url);
}

/** Попадания очереди. Нет поля или мусор — шестнадцать. */
function hitsOf(mark: DockHangarMark): number {
  const hp = mark.hp;
  if (hp === undefined || !Number.isFinite(hp)) {
    return HITS;
  }
  return Math.max(1, Math.round(hp));
}

/** Сторона кадра. Меньше пикселя не берём. */
function sideOf(value: number | undefined): number | undefined {
  if (value === undefined || !Number.isFinite(value) || value < 1) {
    return undefined;
  }
  return value;
}

/** 180 зеркалит лист. Другое число — как нарисован. */
function mirrorOf(yaw: number | undefined): boolean {
  return yaw === 180;
}

/**
 * Размер у дорожки. Нет обеих сторон — лист.
 * Одна сторона тянет вторую по пропорции листа.
 */
function boxSize(
  srcW: number,
  srcH: number,
  w: number | undefined,
  h: number | undefined,
): { w: number; h: number } {
  if (w !== undefined && h !== undefined) {
    return { w, h };
  }
  if (w !== undefined && srcW > 0) {
    return { w, h: srcH * (w / srcW) };
  }
  if (h !== undefined && srcH > 0) {
    return { w: srcW * (h / srcH), h };
  }
  return { w: srcW, h: srcH };
}

/**
 * Один ангар. Лист с лёгким разворотом влево.
 * Подошва на линии марки, глубина уменьшает кадр.
 * yaw 180 рисует зеркало, маска попадания совпадает с картинкой.
 */
export class FieldDockHangar implements BarrelPose {
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  mask: Uint8Array | null = null;
  whole = true;
  readonly image: Phaser.GameObjects.Image;
  /** Земля подошвы. В списке поля сразу за листом. Нет, если срез прямой. */
  readonly seat: Phaser.GameObjects.Graphics | null;
  private readonly index: number;
  private readonly rx: number;
  private readonly ry: number;
  private readonly dx: number;
  private readonly horizon: boolean;
  private readonly score: number;
  private readonly firm: boolean;
  /** Земля закрывает прямую подошву. */
  readonly smooth: boolean;
  private readonly mirror: boolean;
  private readonly maxHp: number;
  private readonly boxW: number | undefined;
  private readonly boxH: number | undefined;
  private readonly srcKey: string;
  private readonly skinKey: string;
  private hp: number;
  /** 0 — целый. 1–3 — трещины, как у ангара 1-3. */
  private stage = 0;
  private skin: Skin | null = null;
  private field: Rect | null = null;
  private sole = 0;
  private phase: HangarPhase = 'up';
  private paintedPhase: HangarPhase = 'up';
  private collapse = 0;
  private clock = 0;
  private dustDue = 0;
  private standing: Uint8ClampedArray | null = null;
  private standW = 0;
  private standH = 0;
  private paintedW = 0;
  private paintedH = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    index: number,
    mark: DockHangarMark,
    layer: Phaser.GameObjects.Container,
    private readonly fx: DockHangarFx,
  ) {
    this.index = index;
    this.rx = mark.x;
    this.ry = mark.y;
    this.dx = mark.dx ?? 0;
    this.horizon = mark.horizon ?? false;
    this.score = mark.score ?? SCORE;
    this.firm = firmDockHangar(mark);
    this.smooth = mark.smooth !== false;
    this.mirror = mirrorOf(mark.yaw);
    this.maxHp = hitsOf(mark);
    this.boxW = sideOf(mark.w);
    this.boxH = sideOf(mark.h);
    this.hp = this.maxHp;
    this.srcKey = SHEET.key;
    this.skinKey = `dock-hangar-skin-${index}`;
    this.image = scene.add
      .image(0, 0, SHEET.key)
      .setOrigin(0.5, 0.5)
      .setDepth(0.4)
      .setVisible(false);
    this.seat = this.smooth ? scene.add.graphics() : null;
    layer.add(this.image);
    if (this.seat) {
      layer.add(this.seat);
    }
  }

  note(): DockHangarRow {
    return {
      hp: this.hp,
      whole: this.whole,
    };
  }

  recall(row: Record<string, unknown>): void {
    if (this.firm) {
      this.hp = this.maxHp;
      this.whole = true;
    } else {
      const life = takeLife(row, this.hp, this.maxHp, this.whole);
      this.hp = life.hp;
      this.whole = life.whole;
    }
    this.stage = this.whole
      ? woundStage(this.hp, this.maxHp, house.blasts)
      : house.blasts - 1;
    this.phase = this.whole ? 'up' : 'scrap';
    this.paintedW = 0;
    if (this.field) {
      this.place(this.field);
    }
  }

  /** Лист с учётом глубины. Подошва на линии марки. */
  place(field: Rect): void {
    this.field = field;
    if (!this.scene.textures.exists(this.srcKey)) {
      this.image.setVisible(false);
      return;
    }
    const sole = this.horizon
      ? field.y + belowHorizon(this.ry, field)
      : field.y + this.ry * field.height;
    this.sole = sole;
    const source = this.scene.textures.get(this.srcKey).getSourceImage() as {
      width: number;
      height: number;
    };
    const depth = fieldScale(sole, field) * fitScale(field);
    const box = boxSize(source.width, source.height, this.boxW, this.boxH);
    const dw = Math.max(8, Math.round(box.w * depth));
    const dh = Math.max(8, Math.round(box.h * depth));
    if (
      !this.skin ||
      this.paintedW !== dw ||
      this.paintedH !== dh ||
      this.paintedPhase !== this.phase
    ) {
      this.skin = paintBox(
        this.scene,
        this.srcKey,
        this.skinKey,
        dw,
        dh,
        this.mirror,
        this.stage,
      );
      this.mask = this.skin.mask;
      this.holdStanding();
      if (this.phase === 'scrap') {
        this.applyRemains();
      } else if (this.phase === 'collapse') {
        this.applySink(this.dropNow());
      }
      this.paintedW = dw;
      this.paintedH = dh;
      this.paintedPhase = this.phase;
      this.image.setTexture(this.skinKey);
    }
    const skin = this.skin;
    if (!skin) {
      this.image.setVisible(false);
      return;
    }
    const fit = source.width > 0 ? dw / source.width : depth;
    this.x = field.x + this.rx * field.width + this.dx * fit;
    this.plant(skin);
    this.image.setVisible(true);
    this.ignite();
  }

  /** Целый и остов сидят на земле. Пока лист оседает — подошва без земли. */
  sits(): boolean {
    return this.phase !== 'collapse';
  }

  step(delta: number): void {
    if (this.phase !== 'collapse') {
      return;
    }
    this.clock += delta;
    this.collapse += delta / house.collapseMs;
    this.dustDue += delta;
    const t = Math.min(1, this.collapse);
    this.applySink(Math.round(easeIn(t) * maxDrop(this.standH)));
    this.sway(t);
    while (this.dustDue >= 100) {
      this.dustDue -= 100;
      this.puff();
    }
    if (this.collapse < 1) {
      return;
    }
    this.phase = 'scrap';
    this.paintedPhase = 'scrap';
    this.applyRemains();
    const skin = this.skin;
    if (skin) {
      this.plant(skin);
    }
    this.ignite();
  }

  face(damage: number): ReturnType<typeof barrelFace> {
    if (this.firm) {
      return null;
    }
    return barrelFace(this, damage, (amount, x, y) => {
      this.wound(amount, x, y);
    });
  }

  shield(): ReturnType<typeof barrelShield> {
    return barrelShield(this);
  }

  blast(x: number, y: number): void {
    if (this.firm) {
      return;
    }
    barrelBlast(this, this.grenadeHit(), x, y, (amount, px, py) => {
      this.wound(amount, px, py);
    });
  }

  /** Доля жизни на одну гранату. Четыре разрыва снимают весь запас. */
  private grenadeHit(): number {
    return Math.max(1, Math.ceil(this.maxHp / house.blasts));
  }

  private wound(amount: number, x: number, y: number): void {
    if (this.firm || !this.whole || amount <= 0) {
      return;
    }
    this.hp -= amount;
    const killing = this.hp <= 0;
    if (killing) {
      this.hp = 0;
    }
    this.fx.spark(x, y, killing);
    this.restage(killing);
    if (!killing) {
      return;
    }
    this.whole = false;
    this.burst();
  }

  /** Новая стадия трещин перерисовывает лист. На сломе — последняя. */
  private restage(killing: boolean): void {
    const next = killing
      ? house.blasts - 1
      : woundStage(this.hp, this.maxHp, house.blasts);
    if (next === this.stage) {
      return;
    }
    this.stage = next;
    this.repaint();
  }

  /** Тот же размер листа, уже с новой стадией трещин. */
  private repaint(): void {
    if (this.paintedW < 1 || this.paintedH < 1) {
      return;
    }
    if (!this.scene.textures.exists(this.srcKey)) {
      return;
    }
    this.skin = paintBox(
      this.scene,
      this.srcKey,
      this.skinKey,
      this.paintedW,
      this.paintedH,
      this.mirror,
      this.stage,
    );
    this.mask = this.skin.mask;
    this.w = this.skin.w;
    this.h = this.skin.h;
    this.image.setTexture(this.skinKey);
    this.image.setDisplaySize(this.w, this.h);
  }

  /**
   * Лист начинает оседать. Очки — в этот момент.
   * Огонь загорается, когда остаётся остов.
   */
  private burst(): void {
    this.phase = 'collapse';
    this.collapse = 0;
    this.clock = 0;
    this.dustDue = 0;
    this.holdStanding();
    const at = breakAt(this.x, this.y, this.rx, this.ry, this.field);
    this.fx.onBreak(this.score, at.rx, at.ry);
    this.puff();
  }

  /** Подошва на линии марки. Высота — текущий холст. */
  private plant(skin: Skin): void {
    const foot = inkFoot(skin.mask, skin.w, skin.h);
    this.w = skin.w;
    this.h = skin.h;
    this.mask = skin.mask;
    this.y = this.sole - foot - 1 + this.h / 2;
    this.image.setDepth(0.4 + this.sole / 10000);
    // Посадка сразу за листом: ближний ангар её закрывает.
    orderByFoot(this.image, this.sole, this.seat ?? undefined);
    this.image.setDisplaySize(this.w, this.h);
    this.image.setPosition(Math.round(this.x), Math.round(this.y));
  }

  /** Снимок целого листа до сдвига вниз. */
  private holdStanding(): void {
    const skin = this.skin;
    if (!skin) {
      return;
    }
    const tex = this.scene.textures.get(
      skin.key,
    ) as Phaser.Textures.CanvasTexture;
    const w = tex.width;
    const h = tex.height;
    const data = tex.context.getImageData(0, 0, w, h).data;
    this.standing = new Uint8ClampedArray(data);
    this.standW = w;
    this.standH = h;
  }

  /** На сколько пикселей лист уже ушёл вниз. */
  private dropNow(): number {
    const t = Math.min(1, this.collapse);
    return Math.round(easeIn(t) * maxDrop(this.standH));
  }

  /** Сдвигает целый лист вниз. Верх пустеет, низ уходит за подошву. */
  private applySink(drop: number): void {
    const src = this.standing;
    if (!src || this.standW < 1 || this.standH < 1) {
      return;
    }
    const pix = new Pix(this.standW, this.standH);
    const shift = Math.max(0, Math.min(this.standH, drop));
    const row = this.standW * 4;
    for (let y = 0; y < this.standH - shift; y += 1) {
      const from = y * row;
      pix.data.set(src.subarray(from, from + row), (y + shift) * row);
    }
    blit(this.scene, this.skinKey, pix);
    this.skin = readSkin(this.scene, this.skinKey);
    this.mask = this.skin.mask;
    this.w = this.skin.w;
    this.h = this.skin.h;
    this.image.setTexture(this.skinKey);
    this.image.setDisplaySize(this.w, this.h);
  }

  /** Нижняя доля целого листа: рваный верх, как остов ангара. */
  private applyRemains(): void {
    const src = this.standing;
    if (!src || this.standW < 1 || this.standH < 1) {
      return;
    }
    const whole = new Pix(this.standW, this.standH);
    whole.data.set(src);
    blit(this.scene, this.skinKey, drawHangarRemains(whole));
    this.skin = readSkin(this.scene, this.skinKey);
    this.mask = this.skin.mask;
    this.image.setTexture(this.skinKey);
  }

  /** Покачивание затухает к концу оседания. */
  private sway(t: number): void {
    const amp = Math.max(1, Math.round(this.w * WOBBLE));
    const fade = 1 - easeIn(t);
    const ox = Math.round(Math.sin(this.clock * 0.046) * amp * fade);
    const oy = Math.round(
      Math.sin(this.clock * 0.037) * Math.max(1, amp * 0.5) * fade,
    );
    this.image.setPosition(Math.round(this.x) + ox, Math.round(this.y) + oy);
  }

  /** Пыль у подошвы. */
  private puff(): void {
    if (this.w < 1) {
      return;
    }
    this.fx.dust(this.x - this.w / 2, this.x + this.w / 2, this.sole, this.w);
  }

  /** Огонь на остове. Целый лист и оседание очаг не держат. */
  private ignite(): void {
    if (this.phase !== 'scrap' || this.w < 1) {
      return;
    }
    const span = Math.max(20, Math.round(this.w * 0.62));
    const lip = this.sole - this.h * 0.56;
    this.fx.fire.light(
      this.index,
      this.x,
      lip,
      span,
      this.image.depth + 0.0004,
    );
  }
}

function easeIn(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u;
}

/** Доля высоты, которая уходит под подошву. Снизу остаётся остов ангара. */
function maxDrop(h: number): number {
  return Math.round(h * (1 - hangar.remains));
}

function paintBox(
  scene: Phaser.Scene,
  srcKey: string,
  destKey: string,
  dw: number,
  dh: number,
  mirror: boolean,
  stage: number,
): Skin {
  const source = scene.textures
    .get(srcKey)
    .getSourceImage() as CanvasImageSource;
  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ангар не нарисован');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, dw, dh);
  ctx.drawImage(source, 0, 0, dw, dh);
  if (scene.textures.exists(destKey)) {
    scene.textures.remove(destKey);
  }
  const added = scene.textures.addCanvas(destKey, canvas);
  if (!added) {
    throw new Error('ангар не нарисован');
  }
  added.setFilter(Phaser.Textures.FilterMode.NEAREST);
  if (stage > 0) {
    scarSheet(scene, destKey, stage);
  }
  if (mirror) {
    mirrorSheet(scene, destKey);
  }
  return readSkin(scene, destKey);
}

/** Стадии 1–3 по чистому листу, как у ангара на 1-3. Дыр нет. */
function scarSheet(scene: Phaser.Scene, key: string, stage: number): void {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const w = tex.width;
  const h = tex.height;
  if (w < 1 || h < 1) {
    return;
  }
  const pix = new Pix(w, h);
  pix.data.set(tex.context.getImageData(0, 0, w, h).data);
  scarLikeHangar(pix, stage);
  blit(scene, key, pix);
}

/** Зеркало после трещин, чтобы они остались на тех же панелях. */
function mirrorSheet(scene: Phaser.Scene, key: string): void {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const w = tex.width;
  const h = tex.height;
  const copy = document.createElement('canvas');
  copy.width = w;
  copy.height = h;
  const from = copy.getContext('2d');
  if (!from) {
    return;
  }
  from.drawImage(tex.getSourceImage() as CanvasImageSource, 0, 0);
  const ctx = tex.context;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(copy, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function readSkin(scene: Phaser.Scene, key: string): Skin {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const w = tex.width;
  const h = tex.height;
  const data = tex.context.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i += 1) {
    mask[i] = data[i * 4 + 3]! > 20 ? 1 : 0;
  }
  return { key, w, h, mask };
}

/** Нижний плотный ряд листа. Подошва садится на него. */
function inkFoot(mask: Uint8Array, w: number, h: number): number {
  for (let y = h - 1; y >= 0; y -= 1) {
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      if (mask[row + x] === 1) {
        return y;
      }
    }
  }
  return h - 1;
}
