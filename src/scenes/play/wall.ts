import Phaser from 'phaser';
import { columnIndex, rectsOverlap, type HitBox } from '../../combat';
import { palette, wall } from '../../constants';
import {
  soldierBodyY,
  wallBottomY,
  wallTopY,
  type FrameLayout,
} from '../../layout';
import { readNum } from '../../keep';
import { hash } from './pix';
import type { Sparks } from './sparks';

export type WallGeom = {
  top: number;
  height: number;
  trackX: number;
  trackY: number;
  trackH: number;
  colW: number;
};

/** Передняя стена по колонкам дорожки. Целая секция закрывает тело. */
export class FrontWall {
  private readonly hp: number[];
  /**
   * Кладка листа. null — лица ещё нет, голая секция берёт всю полосу колонки.
   */
  private readonly face: ({ left: number; right: number } | null)[];

  constructor(mask: readonly boolean[]) {
    this.hp = mask.map((up) => (up ? wall.hits : 0));
    this.face = mask.map(() => null);
  }

  /**
   * Горизонталь непрозрачной кладки. Лист уже сдвинут встык и колонку целиком
   * не держит.
   */
  setFace(column: number, face: { left: number; right: number } | null): void {
    if (column < 0 || column >= this.face.length) return;
    this.face[column] = face;
  }

  up(column: number): boolean {
    return (this.hp[column] ?? 0) > 0;
  }

  note(): number[] {
    return [...this.hp];
  }

  /** Жизни секций. Обновление страницы ставит их до первой отрисовки. */
  recall(hp: readonly number[]): void {
    for (let i = 0; i < this.hp.length && i < hp.length; i += 1) {
      const n = readNum(hp[i]);
      if (n === null) continue;
      this.hp[i] = Math.min(wall.hits, Math.max(0, Math.round(n)));
    }
  }

  count(): number {
    return this.hp.length;
  }

  columnWidth(view: FrameLayout): number {
    return view.track.width / this.hp.length;
  }

  columnAt(view: FrameLayout, x: number): number {
    const track = view.track;
    return columnIndex(x, track.x, track.width, this.hp.length);
  }

  columnCenter(view: FrameLayout, column: number): number {
    const geom = this.geom(view);
    return geom.trackX + (column + 0.5) * geom.colW;
  }

  /** Живые секции, чьё лицо входит в квадрат креста. */
  hitColumns(view: FrameLayout, box: HitBox): number[] {
    const columns: number[] = [];
    for (let column = 0; column < this.hp.length; column += 1) {
      const face = this.stoneRect(view, column);
      if (!face || !rectsOverlap(box, face)) continue;
      columns.push(column);
    }
    return columns;
  }

  /**
   * Куда летит пуля. Горизонталь — тело, если оно передано.
   * Высота — макушка стены, только когда кладка закрывает эту точку.
   * Сдвинутый лист оставляет пустую полосу колонки: туда пуля идёт в стойку.
   */
  impact(
    view: FrameLayout,
    column: number,
    body?: { column: number; x: number },
  ): { x: number; y: number } {
    const geom = this.geom(view);
    const x =
      body && body.column === column ? body.x : this.columnCenter(view, column);
    const y = this.covers(view, column, x)
      ? geom.top
      : soldierBodyY(view.track);
    return { x, y };
  }

  /**
   * Стоящая кладка закрывает x. Лист — по своим чернилам, голая секция — по
   * всей полосе.
   */
  covers(view: FrameLayout, column: number, x: number): boolean {
    if (!this.up(column)) return false;
    const ink = this.face[column];
    if (ink) return x >= ink.left && x < ink.right;
    const stone = this.stoneRect(view, column);
    if (!stone) return false;
    return x >= stone.left && x < stone.right;
  }

  /**
   * Очередь колет на удар ствола.
   * flash — крест вспышки. Лист забора рисует свои осколки и крест не берёт.
   * miss — секция уже лежала, chip — ещё стоит, down — этот удар её снял.
   */
  chip(
    column: number,
    x: number,
    y: number,
    sparks: Sparks,
    amount = 1,
    flash = true,
  ): 'miss' | 'chip' | 'down' {
    const hp = this.hp[column] ?? 0;
    if (hp <= 0 || amount <= 0) return 'miss';
    this.hp[column] = Math.max(0, hp - amount);
    if (flash) sparks.add(x, y, 90, 'chip');
    return this.hp[column] <= 0 ? 'down' : 'chip';
  }

  /** Граната снимает секцию целиком. false — секция уже лежала. */
  ruin(
    column: number,
    x: number,
    y: number,
    sparks: Sparks,
    flash = true,
  ): boolean {
    if ((this.hp[column] ?? 0) <= 0) return false;
    this.hp[column] = 0;
    if (flash) sparks.add(x, y, 160, 'land');
    return true;
  }

  /** Лицо секции без листа. Кладку листа считает забор. */
  stoneRect(
    view: FrameLayout,
    column: number,
  ): { left: number; right: number; top: number; bottom: number } | null {
    if ((this.hp[column] ?? 0) <= 0) return null;
    const geom = this.geom(view);
    const left = Math.round(geom.trackX + column * geom.colW + wall.seam / 2);
    const width = Math.round(geom.colW - wall.seam);
    if (width <= 0) return null;
    return {
      left,
      right: left + width,
      top: geom.top,
      bottom: geom.top + geom.height,
    };
  }

  geom(view: FrameLayout): WallGeom {
    const track = view.track;
    const bottom = wallBottomY(track);
    const top = wallTopY(track);
    return {
      top,
      height: Math.max(1, bottom - top),
      trackX: track.x,
      trackY: track.y,
      trackH: track.height,
      colW: track.width / this.hp.length,
    };
  }

  draw(
    gfx: Phaser.GameObjects.Graphics,
    view: FrameLayout,
    sheet: ReadonlySet<number>,
  ): void {
    const geom = this.geom(view);
    const courses = wall.stripes;
    const per = wall.hits / courses;
    const gap = 2;
    const courseH = (geom.height - gap * (courses - 1)) / courses;
    for (let i = 0; i < this.hp.length; i += 1) {
      if (sheet.has(i)) continue;
      const hp = this.hp[i] ?? 0;
      const x = Math.round(geom.trackX + i * geom.colW + wall.seam / 2);
      const width = Math.round(geom.colW - wall.seam);
      if (width <= 0 || hp <= 0) continue;
      const gone = Math.min(courses - 1, Math.floor((wall.hits - hp) / per));
      const chipped = (wall.hits - hp) % per !== 0;
      const y0 = Math.round(geom.top + gone * (courseH + gap));
      const bottom = geom.top + geom.height;
      gfx.fillStyle(palette.mortar, 1);
      gfx.fillRect(x, y0, width, Math.max(1, bottom - y0));
      gfx.fillStyle(palette.joint, 1);
      gfx.fillRect(
        Math.round(geom.trackX + i * geom.colW),
        y0,
        Math.max(1, wall.seam - 1),
        Math.max(1, bottom - y0),
      );
      for (let course = gone; course < courses; course += 1) {
        const y = Math.round(geom.top + course * (courseH + gap));
        const ch = Math.max(3, Math.round(courseH));
        const hurt = course === gone && (chipped || hp <= per);
        stones(gfx, x, y, width, ch, i, course, hurt, hp <= per);
      }
    }
  }
}

/**
 * Песчаник вперевязку. Сбитый верхний ряд теряет камни, колонка при этом ещё
 * стоит.
 */
function stones(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  column: number,
  course: number,
  hurt: boolean,
  crit: boolean,
): void {
  const count = Math.max(1, Math.floor(width / 14));
  const sw = width / count;
  const bond = course % 2 === 1 ? sw / 2 : 0;
  gfx.fillStyle(palette.wallLite, 1);
  gfx.fillRect(x, y, width, 2);
  const missing = hurt ? hash(column, course) % count : -1;
  for (let s = 0; s < count; s += 1) {
    if (s === missing) continue;
    const raw = x + s * sw + bond;
    const bx = Math.max(x + 1, Math.round(raw));
    const ex = Math.min(x + width - 1, Math.round(raw + sw - 1));
    if (ex - bx < 2) continue;
    const tone = crit
      ? palette.wallCrit
      : hurt
        ? palette.wallHurt
        : (s + course) % 2 === 0
          ? palette.wall
          : palette.wallBand;
    gfx.fillStyle(tone, 1);
    gfx.fillRect(bx, y + 2, ex - bx, Math.max(1, height - 4));
    gfx.fillStyle(palette.wallLite, 1);
    gfx.fillRect(bx, y + 2, ex - bx, 1);
    gfx.fillStyle(palette.joint, 1);
    gfx.fillRect(bx, y + height - 2, ex - bx, 1);
  }
}
