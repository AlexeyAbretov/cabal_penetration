import Phaser from 'phaser';
import { clamp01 } from '../clamp';
import { readHits } from '../fieldSnapshot';
import type { Rect } from '../layout';
import { belowHorizon, fieldScale, fitScale } from '../layout';
import { palette } from '../palette';
import { orderByFoot } from '../gfx/fieldOrder';
import { hash } from '../gfx/pix';
import { solidSeat, type Skin } from '../gfx/skin';
import {
  barrelBlast,
  barrelBox,
  barrelFace,
  barrelShield,
  breakAt,
  takeLife,
  type BarrelPose,
} from '../barrels';
import { stampMetalScar } from '../gfx/metalScar';

/** Узкий торец на камеру или длинная стенка, чуть повёрнутая вправо. */
export type ContainerTurn = 'end' | 'side';

/** Четыре листа одного поворота. Слева направо, сверху вниз. */
export type ContainerVariant = 0 | 1 | 2 | 3;

/**
 * Судовой контейнер. Глубина уменьшает лист.
 * Очередь игрока колет: трещина, вмятина и искры.
 * Граната игрока снимает сразу.
 * Чужая пуля, ракета и разрыв контейнер не берут.
 * Слом режет верх на куски того же металла. Нижняя доля остаётся.
 * Дыр, огня, дыма и взрыва нет.
 * С firm пуля и граната не берут, бонус не роняет. Пехоту закрывает.
 */
export type ContainerMark = {
  turn: ContainerTurn;
  variant: ContainerVariant;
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
   * Попаданий очереди игрока до слома. Нет — восемь.
   * Граната игрока снимает сразу. С firm не действует.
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
  /** Очки в момент слома. Нет — номинал контейнера. */
  score?: number;
};

/** Пуля и граната контейнер не берут. */
export function firmContainer(mark: ContainerMark): boolean {
  return mark.firm === true;
}

/** Точка трещины и вмятины. Доли ширины и высоты листа. */
export type ContainerHit = { u: number; v: number };

/** Строка одного контейнера. Следы — трещины и вмятины, без дыр. */
export type ContainerRow = {
  hp: number;
  whole: boolean;
  /** Доли листа. Старая запись без поля — следов нет. */
  hits?: ContainerHit[];
};

export type ContainerFx = {
  onBreak: (score: number, rx: number, ry: number) => void;
  /** Искра в точке удара. heavy — этот удар ломает лист. */
  spark: (x: number, y: number, heavy: boolean) => void;
  /**
   * Верх листа режется на куски. Каждый летит от середины в свою сторону.
   * Нижняя доля остаётся на листе.
   */
  shatter: (
    key: string,
    left: number,
    top: number,
    w: number,
    h: number,
    remains: number,
  ) => void;
};

type Sheet = { readonly key: string; readonly url: string };

const END: readonly Sheet[] = [
  { key: 'container-end-0', url: 'assets/containers/end-0.png' },
  { key: 'container-end-1', url: 'assets/containers/end-1.png' },
  { key: 'container-end-2', url: 'assets/containers/end-2.png' },
  { key: 'container-end-3', url: 'assets/containers/end-3.png' },
];

const SIDE: readonly Sheet[] = [
  { key: 'container-side-0', url: 'assets/containers/side-0.png' },
  { key: 'container-side-1', url: 'assets/containers/side-1.png' },
  { key: 'container-side-2', url: 'assets/containers/side-2.png' },
  { key: 'container-side-3', url: 'assets/containers/side-3.png' },
];

/** Жизней до слома. Граната игрока снимает сразу. */
const HITS = 8;
/** Следов на одном листе. Дальше только искры. */
const SCARS = 48;
/** Очки, если марка не задала свои. */
const SCORE = 1000;
/** Нижняя доля листа после слома. */
const REMAINS = 0.34;

export function loadContainerSheets(scene: Phaser.Scene): void {
  for (const sheet of [...END, ...SIDE]) {
    scene.load.image(sheet.key, sheet.url);
  }
}

function sheetOf(mark: ContainerMark): Sheet {
  const row = mark.turn === 'side' ? SIDE : END;
  return row[mark.variant] ?? row[0]!;
}

/** Попадания очереди. Нет поля или мусор — восемь. */
function hitsOf(mark: ContainerMark): number {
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
 * Один контейнер. Лист своего поворота и варианта.
 * Подошва на линии марки, глубина уменьшает кадр.
 */
export class FieldContainer implements BarrelPose {
  x = 0;
  y = 0;
  w = 0;
  h = 0;
  mask: Uint8Array | null = null;
  whole = true;
  readonly image: Phaser.GameObjects.Image;
  /** Земля подошвы. В списке поля сразу за листом. Нет, если срез прямой. */
  readonly seat: Phaser.GameObjects.Graphics | null;
  private readonly rx: number;
  private readonly ry: number;
  private readonly dx: number;
  private readonly horizon: boolean;
  private readonly score: number;
  private readonly firm: boolean;
  /** Земля закрывает прямую подошву. */
  readonly smooth: boolean;
  private readonly maxHp: number;
  private readonly boxW: number | undefined;
  private readonly boxH: number | undefined;
  private readonly srcKey: string;
  private readonly skinKey: string;
  private hp: number;
  private hits: ContainerHit[] = [];
  private skin: Skin | null = null;
  private field: Rect | null = null;
  private paintedW = 0;
  private paintedH = 0;
  private paintedWhole = true;

  constructor(
    private readonly scene: Phaser.Scene,
    index: number,
    mark: ContainerMark,
    layer: Phaser.GameObjects.Container,
    private readonly fx: ContainerFx,
  ) {
    const sheet = sheetOf(mark);
    this.rx = mark.x;
    this.ry = mark.y;
    this.dx = mark.dx ?? 0;
    this.horizon = mark.horizon ?? false;
    this.score = mark.score ?? SCORE;
    this.firm = firmContainer(mark);
    this.smooth = mark.smooth !== false;
    this.maxHp = hitsOf(mark);
    this.boxW = sideOf(mark.w);
    this.boxH = sideOf(mark.h);
    this.hp = this.maxHp;
    this.srcKey = sheet.key;
    this.skinKey = `container-skin-${index}`;
    this.image = scene.add
      .image(0, 0, sheet.key)
      .setOrigin(0.5, 0.5)
      .setDepth(0.4)
      .setVisible(false);
    this.seat = this.smooth ? scene.add.graphics() : null;
    layer.add(this.image);
    if (this.seat) {
      layer.add(this.seat);
    }
  }

  note(): ContainerRow {
    return {
      hp: this.hp,
      whole: this.whole,
      hits: this.hits.map((hit) => ({ u: hit.u, v: hit.v })),
    };
  }

  recall(row: Record<string, unknown>): void {
    if (this.firm) {
      this.hp = this.maxHp;
      this.whole = true;
      this.hits = [];
    } else {
      const life = takeLife(row, this.hp, this.maxHp, this.whole);
      this.hp = life.hp;
      this.whole = life.whole;
      this.hits = readHits(row.hits, SCARS, (_row, hit) => hit);
    }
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
      this.paintedWhole !== this.whole
    ) {
      this.skin = paintBox(
        this.scene,
        this.srcKey,
        this.skinKey,
        dw,
        dh,
        !this.whole,
      );
      this.mask = this.skin.mask;
      this.paintScars();
      this.paintedW = dw;
      this.paintedH = dh;
      this.paintedWhole = this.whole;
      this.image.setTexture(this.skinKey);
    }
    const skin = this.skin;
    if (!skin) {
      this.image.setVisible(false);
      return;
    }
    const foot = inkFoot(skin.mask, skin.w, skin.h);
    this.w = skin.w;
    this.h = skin.h;
    const fit = source.width > 0 ? dw / source.width : depth;
    this.x = field.x + this.rx * field.width + this.dx * fit;
    this.y = sole - foot - 1 + this.h / 2;
    this.image.setDepth(0.4 + sole / 10000);
    // Посадка сразу за листом: ближний ангар её закрывает.
    orderByFoot(this.image, sole, this.seat ?? undefined);
    this.image.setDisplaySize(this.w, this.h);
    this.image.setPosition(Math.round(this.x), Math.round(this.y));
    this.image.setVisible(true);
  }

  step(_delta: number): void {
    return;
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
    barrelBlast(this, this.hp, x, y, (amount, px, py) => {
      this.wound(amount, px, py);
    });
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
    this.markHit(x, y, killing);
    if (!killing) {
      return;
    }
    this.whole = false;
    this.burst();
  }

  /** Трещина и вмятина в точку удара. Искры с того же места. */
  private markHit(x: number, y: number, heavy: boolean): void {
    this.fx.spark(x, y, heavy);
    const skin = this.skin;
    if (!skin || this.hits.length >= SCARS) {
      return;
    }
    const uv = texelOf(this, x, y);
    if (!uv) {
      return;
    }
    const seat = solidSeat(skin.mask, skin.w, skin.h, uv.u, uv.v);
    if (!seat) {
      return;
    }
    const index = this.hits.length;
    this.hits.push(seat);
    stampMetalScar(this.scene, skin.key, seat.u, seat.v, index);
  }

  /** Те же следы после смены размера листа. */
  private paintScars(): void {
    const skin = this.skin;
    if (!skin) {
      return;
    }
    for (let i = 0; i < this.hits.length; i += 1) {
      const hit = this.hits[i];
      if (!hit) {
        continue;
      }
      stampMetalScar(this.scene, skin.key, hit.u, hit.v, i);
    }
  }

  /**
   * Верх летит кусками. Нижняя доля остаётся на том же холсте,
   * подошва не прыгает. Очки — в момент слома. Огня нет.
   */
  private burst(): void {
    const skin = this.skin;
    if (skin) {
      const face = barrelBox(this);
      this.fx.shatter(skin.key, face.left, face.top, skin.w, skin.h, REMAINS);
      cutStub(this.scene, skin.key, REMAINS);
      const next = readSkin(this.scene, skin.key);
      this.skin = next;
      this.mask = next.mask;
      this.paintedWhole = false;
    }
    const at = breakAt(this.x, this.y, this.rx, this.ry, this.field);
    this.fx.onBreak(this.score, at.rx, at.ry);
  }
}

function paintBox(
  scene: Phaser.Scene,
  srcKey: string,
  destKey: string,
  dw: number,
  dh: number,
  stub: boolean,
): Skin {
  const source = scene.textures
    .get(srcKey)
    .getSourceImage() as CanvasImageSource;
  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('контейнер не нарисован');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, dw, dh);
  ctx.drawImage(source, 0, 0, dw, dh);
  if (scene.textures.exists(destKey)) {
    scene.textures.remove(destKey);
  }
  const added = scene.textures.addCanvas(destKey, canvas);
  if (!added) {
    throw new Error('контейнер не нарисован');
  }
  added.setFilter(Phaser.Textures.FilterMode.NEAREST);
  if (stub) {
    cutStub(scene, destKey, REMAINS);
  }
  return readSkin(scene, destKey);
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

/** Доля листа в точке удара. Крест за холстом садится на кромку. */
function texelOf(
  box: BarrelPose,
  x: number,
  y: number,
): { u: number; v: number } | null {
  if (box.w < 1 || box.h < 1) {
    return null;
  }
  const face = barrelBox(box);
  return {
    u: clamp01((x - face.left) / box.w),
    v: clamp01((y - face.top) / box.h),
  };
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

/** Оставляет нижнюю долю. Рваный край, подошва на том же пикселе. */
function cutStub(scene: Phaser.Scene, key: string, remains: number): void {
  const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const w = tex.width;
  const h = tex.height;
  const ctx = tex.context;
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  const base = Math.round(h * (1 - remains));
  for (let x = 0; x < w; x += 1) {
    const jag = (hash(x, 11) % 5) - 2;
    const tooth = hash(x, 4) % 6 === 0 ? 1 + (hash(x, 5) % 2) : 0;
    const lip = base + jag;
    for (let y = 0; y < h; y += 1) {
      const i = (y * w + x) * 4;
      if (y < lip - tooth) {
        data[i + 3] = 0;
        continue;
      }
      if (data[i + 3]! < 20) {
        continue;
      }
      if (y <= lip) {
        mixLine(data, i);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function mixLine(data: Uint8ClampedArray, i: number): void {
  const color = palette.line;
  const t = 0.55;
  const r = (color >> 16) & 255;
  const g = (color >> 8) & 255;
  const b = color & 255;
  data[i] = Math.round(data[i]! + (r - data[i]!) * t);
  data[i + 1] = Math.round(data[i + 1]! + (g - data[i + 1]!) * t);
  data[i + 2] = Math.round(data[i + 2]! + (b - data[i + 2]!) * t);
}
