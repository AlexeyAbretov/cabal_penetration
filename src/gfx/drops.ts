import Phaser from 'phaser';
import {
  bonusAppear,
  bonusPickup,
  grenadeDrop,
  machinegunDrop,
  pickup,
  plaqueDrop,
  shotgunDrop,
  soldierBox,
  starDrop,
  type DropKind,
} from '../constants';
import { palette } from '../palette';
import { effectLoudness } from '../soundVolume';
import { readNum, readRecord, type DropRow } from '../fieldSnapshot';
import { soldierFeetY, type FrameLayout } from '../layout';
import type { Sparks } from './sparks';

type Item = {
  kind: DropKind;
  rx: number;
  ry: number;
  fall: number;
  landed: boolean;
  taken: boolean;
  icon: Phaser.GameObjects.Image;
};

type Body = {
  x: number;
  y: number;
  w: number;
  h: number;
};

/**
 * Мешок бонусов картинки. Длина списка любая: ноль, меньше объектов или
 * больше них.
 * Слом забирает следующую долю и роняет не больше одного бонуса.
 * Пустая доля ничего не роняет. Лишние записи не выпадают.
 * Доля берётся по порядку сломов.
 */
export class DropBag {
  private slots: DropKind[][];
  private next = 0;

  constructor(kinds: readonly DropKind[], objects: number) {
    this.slots = dealShares(kinds, objects);
  }

  take(): readonly DropKind[] {
    const step = takeOne(this.slots, this.next);
    this.next = step.next;
    return step.kinds;
  }

  /**
   * Хвост долей, включая пустые: обновление не сдвигает, кому что досталось.
   */
  note(): DropKind[][] {
    return this.slots.slice(this.next).map((slot) => [...slot]);
  }

  /**
   * Тот же хвост. Старая запись — плоский остаток: следующий дроп был в конце.
   * Иначе сломанное после обновления выпало бы второй раз другим бонусом.
   */
  recall(data: unknown): void {
    const slots = readBagSlots(data);
    if (slots === null) {
      return;
    }
    this.slots = slots;
    this.next = 0;
  }
}

const dropKinds: readonly DropKind[] = [
  'grenades',
  'machinegun',
  'shotgun',
  'star',
  'bonus',
  'medal',
  'ton',
  'fivek',
  'tenk',
];

function isDrop(value: unknown): value is DropKind {
  return dropKinds.includes(value as DropKind);
}

function readBagSlots(data: unknown): DropKind[][] | null {
  if (!Array.isArray(data)) {
    return null;
  }
  if (data.length === 0) {
    return [];
  }
  if (Array.isArray(data[0])) {
    return readShares(data);
  }
  return readFlatRemainder(data);
}

function readShares(data: unknown[]): DropKind[][] | null {
  const slots: DropKind[][] = [];
  for (const slot of data) {
    if (!Array.isArray(slot)) {
      return null;
    }
    const kinds: DropKind[] = [];
    for (const item of slot) {
      if (!isDrop(item)) {
        return null;
      }
      kinds.push(item);
    }
    slots.push(kinds);
  }
  return slots;
}

/** Старый мешок: следующий дроп лежал в конце, лишние не выпадали. */
function readFlatRemainder(data: unknown[]): DropKind[][] | null {
  const slots: DropKind[][] = [];
  for (let i = data.length - 1; i >= 0; i -= 1) {
    const item = data[i];
    if (!isDrop(item)) {
      return null;
    }
    slots.push([item]);
  }
  return slots;
}

/**
 * Бонусы с врагов. Список картинки любой длины.
 * Ноль записей — никто ничего не роняет. Меньше, чем врагов — часть убийств
 * пустая.
 * Больше, чем врагов — лишние записи не выпадают.
 * С одного убийства падает не больше одного бонуса.
 * Доля берётся по порядку убийств.
 */
export class EnemyBag {
  private slots: DropKind[][];
  private next = 0;

  constructor(kinds: readonly DropKind[], enemies: number) {
    this.slots = dealShares(kinds, enemies);
  }

  take(): readonly DropKind[] {
    const step = takeOne(this.slots, this.next);
    this.next = step.next;
    return step.kinds;
  }

  /**
   * Хвост долей, включая пустые: обновление не сдвигает, кому что досталось.
   */
  note(): DropKind[][] {
    return this.slots.slice(this.next).map((slot) => [...slot]);
  }

  /** Убийства, которые уже были, когда записи долей ещё не было. */
  skip(count: number): void {
    if (count <= 0) {
      return;
    }
    this.next = Math.min(this.slots.length, this.next + Math.floor(count));
  }

  /** Тот же хвост. Неверный список не подменяет доли, собранные на старте. */
  recall(data: unknown): boolean {
    if (!Array.isArray(data)) {
      return false;
    }
    const slots: DropKind[][] = [];
    for (const slot of data) {
      if (!Array.isArray(slot)) {
        return false;
      }
      const kinds: DropKind[] = [];
      for (const item of slot) {
        if (!isDrop(item)) {
          return false;
        }
        kinds.push(item);
      }
      slots.push(kinds);
    }
    this.slots = slots;
    this.next = 0;
    return true;
  }
}

/**
 * Раскладывает записи по долям. Ноль долей — пусто, бонусам некуда падать.
 * В доле не больше одной записи.
 * Записей меньше, чем долей — часть долей пустая.
 * Записей больше — лишние не выпадают.
 */
function dealShares(kinds: readonly DropKind[], shares: number): DropKind[][] {
  const count = Math.max(0, Math.floor(shares));
  const slots: DropKind[][] = Array.from({ length: count }, () => []);
  if (count === 0 || kinds.length === 0) {
    return slots;
  }
  const order = shuffle([...kinds]);
  const seat = shuffle(slots.map((_, index) => index));
  const n = Math.min(order.length, count);
  for (let index = 0; index < n; index += 1) {
    const at = seat[index];
    const kind = order[index];
    if (at !== undefined && kind !== undefined) {
      slots[at].push(kind);
    }
  }
  return slots;
}

/** Слом и убийство забирают свою долю и роняют из неё один бонус. */
function takeOne(
  slots: readonly DropKind[][],
  next: number,
): { next: number; kinds: readonly DropKind[] } {
  const slot = slots[next];
  if (slot === undefined) {
    return { next, kinds: [] };
  }
  const kind = slot[0];
  if (kind === undefined) {
    return { next: next + 1, kinds: [] };
  }
  return { next: next + 1, kinds: [kind] };
}

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = items[i];
    items[i] = items[j];
    items[j] = swap;
  }
  return items;
}

/**
 * Дроп падает твином на дорожку и берётся телом. В воздухе его не подбирают.
 */
export class Drops {
  private items: Item[] = [];
  private frozen = false;
  private readonly gfx: Phaser.GameObjects.Graphics;
  /** Цифры таблички. Выше плашки, иначе их закрывает картинка. */
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly scene: Phaser.Scene;
  private readonly sparks: Sparks;
  private readonly onTake: (kind: DropKind) => void;

  constructor(
    scene: Phaser.Scene,
    sparks: Sparks,
    onTake: (kind: DropKind) => void,
  ) {
    this.scene = scene;
    this.sparks = sparks;
    this.onTake = onTake;
    this.gfx = scene.add.graphics().setDepth(4.2);
    this.marks = scene.add.graphics().setDepth(4.3);
  }

  note(saveFlight = false): DropRow[] {
    return this.items
      .filter((item) => !item.taken)
      .map(({ kind, rx, ry, fall }) =>
        saveFlight ? { kind, rx, ry, fall } : { kind, rx, ry },
      );
  }

  /** В старом снимке все выпавшие бонусы уже лежат. */
  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    for (const item of data) {
      const row = readRecord(item);
      if (!row || !isDrop(row.kind)) {
        continue;
      }
      const rx = readNum(row.rx);
      const ry = readNum(row.ry);
      if (rx === null || ry === null) {
        continue;
      }
      const fall = Math.max(0, Math.min(1, readNum(row.fall) ?? 1));
      this.place(row.kind, rx, ry, fall);
    }
  }

  /**
   * Пулемёт или дробовик уже сыплется или лежит и ещё не подобран.
   */
  looseWeapon(): boolean {
    return this.items.some(
      (item) =>
        !item.taken && (item.kind === 'machinegun' || item.kind === 'shotgun'),
    );
  }

  spawn(kind: DropKind, rx: number, ry: number): void {
    this.place(kind, rx, ry, 0);
    this.playAppear();
  }

  private place(kind: DropKind, rx: number, ry: number, fall: number): void {
    const item: Item = {
      kind,
      rx,
      ry,
      fall,
      landed: fall === 1,
      taken: false,
      icon: this.dropIcon(kind),
    };
    this.items.push(item);
    if (item.landed) {
      return;
    }
    this.scene.tweens.add({
      targets: item,
      fall: 1,
      duration: pickup.fallMs * (1 - fall),
      onComplete: () => {
        item.landed = true;
      },
    });
  }

  /** Один бонус — одна запись. Два выпадения подряд звучат вместе. */
  private playAppear(): void {
    if (!this.scene.cache.audio.exists(bonusAppear.key)) {
      return;
    }
    this.scene.sound.play(bonusAppear.key, {
      volume: effectLoudness(bonusAppear.key, bonusAppear.volume),
    });
  }

  /** Один подбор — одна запись. Два подбора подряд звучат вместе. */
  private playPickup(): void {
    if (!this.scene.cache.audio.exists(bonusPickup.key)) {
      return;
    }
    this.scene.sound.play(bonusPickup.key, {
      volume: effectLoudness(bonusPickup.key, bonusPickup.volume),
    });
  }

  /**
   * Граница сцены: лежащее уже не берётся. Ствол к этому моменту уже сгорел.
   */
  freeze(): void {
    this.frozen = true;
  }

  step(view: FrameLayout, body: Body): void {
    if (this.frozen) {
      return;
    }
    const taken: Item[] = [];
    for (const item of this.items) {
      if (!item.landed || item.taken) {
        continue;
      }
      const at = this.point(view, item);
      const box = iconBox(item.kind);
      if (
        !overlaps(
          at.x,
          at.y,
          box.width,
          box.height,
          body.x,
          body.y,
          body.w,
          body.h,
        )
      ) {
        continue;
      }
      item.taken = true;
      taken.push(item);
      this.sparks.add(at.x, at.y, 120, 'pop');
    }
    if (taken.length === 0) {
      return;
    }
    this.items = this.items.filter((item) => !item.taken);
    for (const item of taken) {
      item.icon.destroy();
      this.playPickup();
      this.onTake(item.kind);
    }
  }

  draw(view: FrameLayout): void {
    const gfx = this.gfx;
    gfx.clear();
    this.marks.clear();
    for (const item of this.items) {
      if (item.taken) {
        continue;
      }
      const at = this.point(view, item);
      if (!item.landed) {
        gfx.fillStyle(palette.black, 0.45);
        gfx.fillRect(Math.round(at.x - 6), Math.round(at.landY - 2), 12, 3);
      }
      item.icon.setPosition(Math.round(at.x), Math.round(at.y));
      const glyphs = plaqueGlyphs(item.kind);
      if (glyphs) {
        paintDigits(this.marks, at.x, at.y, glyphs);
      }
    }
  }

  private dropIcon(kind: DropKind): Phaser.GameObjects.Image {
    const box = iconBox(kind);
    return this.scene.add
      .image(0, 0, box.key)
      .setOrigin(0.5, 0.5)
      .setDepth(4.25);
  }

  private point(
    view: FrameLayout,
    item: Item,
  ): { x: number; y: number; landY: number } {
    const field = view.field;
    const x = field.x + item.rx * field.width;
    const fromY = field.y + item.ry * field.height;
    const landY =
      soldierFeetY(view.track) -
      Math.round(soldierBox.height / 2 - pickup.feet);
    // Доля времени сохраняет скорость при продолжении падения.
    const t = item.landed ? 1 : item.fall * item.fall;
    return { x, y: fromY + (landY - fromY) * t, landY };
  }
}

function iconBox(kind: DropKind): {
  key: string;
  width: number;
  height: number;
} {
  if (kind === 'grenades') {
    return grenadeDrop;
  }
  if (kind === 'machinegun') {
    return machinegunDrop;
  }
  if (kind === 'shotgun') {
    return shotgunDrop;
  }
  if (kind === 'star') {
    return starDrop;
  }
  return plaqueDrop;
}

/** «0», «1» и «5». Клетка 3×5. */
const digitGlyph = {
  '0': '###,# #,# #,# #,###',
  '1': '#  ,## , # , # ,###',
  '5': '###,#  ,###,  #,###',
} as const;

function plaqueGlyphs(kind: DropKind): readonly string[] | null {
  const text =
    kind === 'ton'
      ? '100'
      : kind === 'bonus'
        ? '500'
        : kind === 'medal'
          ? '1000'
          : kind === 'fivek'
            ? '5000'
            : kind === 'tenk'
              ? '10000'
              : null;
  if (!text) {
    return null;
  }
  return [...text].map((char) => digitGlyph[char as keyof typeof digitGlyph]);
}

/** Только цифры, по центру плашки. Точка 2 пикселя. */
function paintDigits(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  glyphs: readonly string[],
): void {
  const dot = 2;
  const gap = 2;
  const digitW = 3 * dot;
  const digitH = 5 * dot;
  const width = glyphs.length * digitW + (glyphs.length - 1) * gap;
  const left = Math.round(x - width / 2);
  const top = Math.round(y - digitH / 2);
  gfx.fillStyle(palette.black, 1);
  glyphs.forEach((glyph, index) => {
    const ox = left + index * (digitW + gap);
    glyph.split(',').forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx += 1) {
        if (row[rx] === '#') {
          gfx.fillRect(ox + rx * dot, top + ry * dot, dot, dot);
        }
      }
    });
  });
}

function overlaps(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return Math.abs(ax - bx) * 2 < aw + bw && Math.abs(ay - by) * 2 < ah + bh;
}
