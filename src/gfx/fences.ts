import Phaser from 'phaser';
import { circleHitsRect, type FlightBlock } from '../hit';
import { shotFace, type ShotFace } from '../cover';
import { sections } from '../world/village';
import { frame, wall } from '../constants';
import type { GroundAt } from '../ground';
import type { FenceMark } from '../types';
import {
  fenceBreakKey,
  fenceFrame,
  fenceIdleKey,
  fenceInk,
  fenceRuinKey,
  ruinVariants,
} from '../fenceSheet';
import { wallBottomY, wallTopY, type FrameLayout } from '../layout';
import { readNum } from '../fieldSnapshot';
import { Debris, onFace, type DebrisKind } from './debris';
import {
  inkLeft as sheetInkLeft,
  inkRect as scaleInk,
  inkRight as sheetInkRight,
} from './inkBox';
import { paintSeat } from './seat';

type InkRect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type Piece = {
  id: number;
  /** Доля ширины дорожки, середина секции. */
  x: number;
  kind: FenceMark['kind'];
  hp: number;
  sprite: Phaser.GameObjects.Sprite;
  breaking: boolean;
  gone: boolean;
  /** Кладка на экране. Пустые поля листа сюда не входят. */
  hit: InkRect | null;
};

/**
 * Лист на передней стене, позади солдата. Секция пулю не пускает, пока цела.
 * Наклонный полёт останавливает первая кладка на отрезке.
 * Когда жизни кончаются, секция играет ролик и оставляет кучу на
 * ширине кладки.
 * Куча пулю не держит. У картинки свой список секций.
 * Удар по камню и бетону сыплет осколки, по ржавому железу — искры,
 * по деревянному ящику — щепки.
 */
export class Fences {
  private readonly pieces: Piece[];
  private readonly scene: Phaser.Scene;
  private readonly seatGfx: Phaser.GameObjects.Graphics;
  private readonly at: GroundAt;
  private seatSig = '';

  constructor(
    scene: Phaser.Scene,
    marks: readonly FenceMark[],
    private readonly debris: Debris,
    at: GroundAt,
  ) {
    this.scene = scene;
    this.at = at;
    this.seatGfx = scene.add.graphics().setDepth(3.52);
    this.pieces = marks.map((mark, id) => {
      const sprite = scene.add
        .sprite(0, 0, fenceIdleKey(mark.kind))
        .setOrigin(0.5, 1)
        .setDepth(3.5)
        .setVisible(false);
      return {
        id,
        x: mark.x,
        kind: mark.kind,
        hp: wall.hits,
        sprite,
        breaking: false,
        gone: false,
        hit: null,
      };
    });
  }

  note(): number[] {
    return this.pieces.map((piece) => piece.hp);
  }

  /** Жизни секций. Обновление страницы ставит их до первой отрисовки. */
  recall(hp: readonly number[]): void {
    for (let i = 0; i < this.pieces.length && i < hp.length; i += 1) {
      const piece = this.pieces[i];
      const n = readNum(hp[i]);
      if (!piece || n === null) {
        continue;
      }
      piece.hp = Math.min(wall.hits, Math.max(0, Math.round(n)));
      if (piece.hp > 0) {
        continue;
      }
      piece.gone = true;
      piece.breaking = false;
      piece.hit = null;
    }
  }

  /** Лист секции. Ближний к камере слой закрывает кладку от пули. */
  faces(wound: (id: number, x: number, y: number) => void): ShotFace[] {
    const out: ShotFace[] = [];
    for (const piece of this.pieces) {
      const hit = piece.hit;
      if (!hit || piece.gone || piece.breaking) {
        continue;
      }
      out.push(
        shotFace(
          piece.sprite,
          hit,
          () => true,
          (x, y) => {
            wound(piece.id, x, y);
          },
        ),
      );
    }
    return out;
  }

  /** Живая кладка и ролик слома. Куча пулю не держит: у неё hit уже снят. */
  blocks(): FlightBlock[] {
    const blocks: FlightBlock[] = [];
    for (const piece of this.pieces) {
      const hit = piece.hit;
      if (!hit || piece.gone) {
        continue;
      }
      blocks.push({
        id: piece.id,
        left: hit.left,
        right: hit.right,
        top: hit.top,
        bottom: hit.bottom,
      });
    }
    return blocks;
  }

  standing(id: number): boolean {
    return (this.pieces[id]?.hp ?? 0) > 0;
  }

  /**
   * Очередь колет секцию.
   * miss — уже лежала, chip — ещё стоит, down — этот удар её снял.
   */
  chip(id: number, amount = 1): 'miss' | 'chip' | 'down' {
    const piece = this.pieces[id];
    if (!piece || piece.hp <= 0 || amount <= 0) {
      return 'miss';
    }
    piece.hp = Math.max(0, piece.hp - amount);
    if (piece.hp > 0) {
      return 'chip';
    }
    this.beginBreak(piece);
    return 'down';
  }

  /** Граната снимает секцию. false — секция уже лежала. */
  ruin(id: number): boolean {
    const piece = this.pieces[id];
    if (!piece || piece.hp <= 0) {
      return false;
    }
    piece.hp = 0;
    this.beginBreak(piece);
    return true;
  }

  /**
   * Крошка с кладки этой секции. heavy — секция только что упала:
   * осколки идут и от удара, и выше-ниже по лицу.
   */
  spray(id: number, x: number, y: number, heavy: boolean): void {
    const piece = this.pieces[id];
    if (!piece || piece.gone) {
      return;
    }
    const kind = chipKind(piece.kind);
    const spot = onFace(piece.hit, x, y);
    this.debris.burst(spot.x, spot.y, kind, heavy, 'wall');
    const hit = piece.hit;
    if (!heavy || !hit) {
      return;
    }
    const mid = (hit.left + hit.right) / 2;
    const upper = hit.top + (hit.bottom - hit.top) * 0.28;
    const lower = hit.top + (hit.bottom - hit.top) * 0.72;
    if (Math.abs(upper - spot.y) > 6) {
      this.debris.burst(mid, upper, kind, false, 'wall');
    }
    if (Math.abs(lower - spot.y) > 6) {
      this.debris.burst(mid, lower, kind, false, 'wall');
    }
  }

  /** Живая кладка в точке прицела. */
  hitsPoint(x: number, y: number): boolean {
    for (const piece of this.pieces) {
      const hit = piece.hit;
      if (!hit || piece.gone || piece.breaking) {
        continue;
      }
      if (x >= hit.left && x <= hit.right && y >= hit.top && y <= hit.bottom) {
        return true;
      }
    }
    return false;
  }

  /** Живые секции, чья кладка входит в круг разрыва. */
  blastIds(x: number, y: number, radius: number): number[] {
    const ids: number[] = [];
    for (const piece of this.pieces) {
      const hit = piece.hit;
      if (!hit || piece.gone || piece.breaking) {
        continue;
      }
      if (!circleHitsRect(x, y, radius, hit)) {
        continue;
      }
      ids.push(piece.id);
    }
    return ids;
  }

  /**
   * Где встать в начале картинки: середина первой секции правого ряда.
   * Один ряд — его средняя секция. Нет стены — null.
   */
  opening(): number | null {
    const rows = this.rows();
    if (rows.length === 0) {
      return null;
    }
    const row = rows.length > 1 ? rows[rows.length - 1] : rows[0];
    if (!row || row.length === 0) {
      return null;
    }
    const piece =
      rows.length > 1 ? row[0] : row[Math.floor((row.length - 1) / 2)];
    return piece?.sprite.x ?? null;
  }

  sync(view: FrameLayout): void {
    const track = view.track;
    const bottom = wallBottomY(track);
    const height = Math.max(1, bottom - wallTopY(track));
    const centers = track.projected
      ? null
      : placeCenters(this.pieces, track.x, track.width, height);
    for (const piece of this.pieces) {
      const sprite = piece.sprite;
      const slot = track.projected ? sections[piece.id] : undefined;
      const sized = slot
        ? fitSection(piece.kind, slot)
        : {
            ...pieceSize(piece, height),
            x: centers?.get(piece.id) ?? sprite.x,
            base: bottom,
          };
      const { x, base } = sized;
      if (piece.gone) {
        piece.hit = null;
        const ruin = fenceRuinKey(piece.kind, piece.id % ruinVariants);
        if (sprite.texture.key !== ruin) {
          sprite.setTexture(ruin);
        }
        sprite.setPosition(x, base);
        sprite.setDisplaySize(sized.width, sized.height);
        sprite.setVisible(true);
        continue;
      }
      sprite.setPosition(x, base);
      sprite.setDisplaySize(sized.width, sized.height);
      piece.hit = inkRect(piece.kind, x, base, sized.width, sized.height);
      sprite.setVisible(true);
    }
    this.paintSeats(view);
  }

  private beginBreak(piece: Piece): void {
    if (piece.breaking || piece.gone) {
      return;
    }
    piece.breaking = true;
    piece.hp = 0;
    const sprite = piece.sprite;
    sprite.play(fenceBreakKey(piece.kind));
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      piece.gone = true;
      piece.hit = null;
      sprite.anims.stop();
      sprite.setTexture(fenceRuinKey(piece.kind, piece.id % ruinVariants));
      sprite.setVisible(true);
    });
  }

  /**
   * Прямую подошву закрывает земля картинки. На ролике посадка пропадает, на
   * куче возвращается.
   */
  private paintSeats(view: FrameLayout): void {
    const sig = this.pieces
      .map((piece) => {
        const sprite = piece.sprite;
        if (piece.breaking && !piece.gone) {
          return '0';
        }
        return [
          sprite.x,
          sprite.y,
          sprite.displayWidth,
          sprite.displayHeight,
        ].join(',');
      })
      .join('|');
    if (sig === this.seatSig) {
      return;
    }
    this.seatGfx.clear();
    let ready = true;
    for (const run of this.rows()) {
      const live = run.filter((piece) => piece.gone || !piece.breaking);
      live.forEach((piece, index) => {
        ready =
          paintSeat(
            this.seatGfx,
            this.scene,
            piece.sprite,
            view.field,
            view.track,
            3,
            {
              left: index === 0,
              right: index === live.length - 1,
              tuft: true,
            },
            this.at,
          ) && ready;
      });
    }
    if (ready) {
      this.seatSig = sig;
    }
  }

  /**
   * Секции слева направо. Соседние, чья кладка сходится, — один ряд:
   * трава садится только по внешним краям. Дыра ряд не склеивает.
   */
  private rows(): Piece[][] {
    const sorted = [...this.pieces].sort((a, b) => a.sprite.x - b.sprite.x);
    const runs: Piece[][] = [];
    for (const piece of sorted) {
      const span = inkSpan(piece);
      const prev = runs[runs.length - 1];
      const tail = prev?.[prev.length - 1];
      const tailSpan = tail ? inkSpan(tail) : null;
      if (prev && tailSpan && span.left <= tailSpan.right + 2) {
        prev.push(piece);
        continue;
      }
      runs.push([piece]);
    }
    return runs;
  }
}

/** Крошка того же материала, что лист. Квадрат сыплет камнем. */
function chipKind(kind: Piece['kind']): DebrisKind {
  if (kind === 'rust') {
    return 'spark';
  }
  if (kind === 'brick') {
    return 'brick';
  }
  if (kind === 'wooden') {
    return 'wood';
  }
  if (kind === 'concrete') {
    return 'concrete';
  }
  if (kind === 'berm') {
    return 'earth';
  }
  return 'stone';
}

/** Подгоняем непрозрачную часть, учитывая поля по краям листа. */
function fitSection(kind: Piece['kind'], slot: (typeof sections)[number]) {
  const frame = fenceFrame(kind);
  const ink = fenceInk(kind);
  return {
    x: slot.x + ((frame.width / 2 - ink.x - ink.w / 2) * slot.width) / ink.w,
    base: slot.bottom + ((frame.height - ink.y - ink.h) * slot.height) / ink.h,
    width: (slot.width * frame.width) / ink.w,
    height: (slot.height * frame.height) / ink.h,
  };
}

function pieceSize(
  piece: Piece,
  height: number,
): { width: number; height: number } {
  return { width: fenceFrame(piece.kind).width, height };
}

/**
 * Середины секций. Соседние с шагом около ширины кладки сходятся встык.
 * Секция держит ширину листа, поэтому ряд собирается по пикселям кладки.
 * Ряд у левого края держится за этот край, ряд у правого — за правый.
 * Одинокая секция и ряд в середине стоят на своём x.
 */
function placeCenters(
  pieces: readonly Piece[],
  trackX: number,
  trackWidth: number,
  height: number,
): Map<number, number> {
  const centers = new Map<number, number>();
  for (const group of rowsByMark(pieces)) {
    const widthOf = (piece: Piece): number => pieceSize(piece, height).width;
    const rel = [0];
    for (let i = 0; i < group.length - 1; i += 1) {
      const right = inkRight(group[i].kind, widthOf(group[i]));
      const left = inkLeft(group[i + 1].kind, widthOf(group[i + 1]));
      rel.push((rel[i] ?? 0) + right - left - 1);
    }
    const first = group[0];
    const last = group[group.length - 1];
    if (!first || !last) {
      continue;
    }
    const lastRel = rel[rel.length - 1] ?? 0;
    const origin = rowOrigin(first, last, lastRel, trackX, trackWidth, widthOf);
    for (let i = 0; i < group.length; i += 1) {
      const piece = group[i];
      if (!piece) {
        continue;
      }
      centers.set(piece.id, Math.round(origin + (rel[i] ?? 0)));
    }
  }
  return centers;
}

/** Секции слева направо. Шаг шире кладки начинает новый ряд. */
function rowsByMark(pieces: readonly Piece[]): Piece[][] {
  const sorted = [...pieces].sort((a, b) => a.x - b.x);
  const groups: Piece[][] = [];
  for (const piece of sorted) {
    const prev = groups[groups.length - 1];
    const tail = prev?.[prev.length - 1];
    if (prev && tail && sameRow(tail, piece)) {
      prev.push(piece);
      continue;
    }
    groups.push([piece]);
  }
  return groups;
}

/** Насколько середины могут разойтись и всё ещё считаться одним рядом. */
const rowSlack = 0.012;

function sameRow(prev: Piece, next: Piece): boolean {
  const span = Math.max(inkShare(prev), inkShare(next));
  return next.x - prev.x <= span + rowSlack;
}

/** Доля опорной дорожки, которую занимает кладка. */
function inkShare(piece: Piece): number {
  const sheet = fenceFrame(piece.kind);
  const width = pieceSize(piece, 1).width;
  return (fenceInk(piece.kind).w * width) / sheet.width / frame.width;
}

/** Середина, если секцию прижать к краю опорного кадра. */
function edgeFlush(piece: Piece): { left: number; right: number } {
  const width = pieceSize(piece, 1).width;
  const home = frame.width;
  return {
    left: -inkLeft(piece.kind, width) / home,
    right: 1 - inkRight(piece.kind, width) / home,
  };
}

/** Насколько x может отступить от края и всё ещё прилипнуть к нему. */
const edgeSlack = 0.008;

function rowOrigin(
  first: Piece,
  last: Piece,
  lastRel: number,
  trackX: number,
  trackWidth: number,
  widthOf: (piece: Piece) => number,
): number {
  const trackRight = trackX + trackWidth;
  if (last.x >= edgeFlush(last).right - edgeSlack) {
    return trackRight - inkRight(last.kind, widthOf(last)) - lastRel;
  }
  if (first.x <= edgeFlush(first).left + edgeSlack) {
    return trackX - inkLeft(first.kind, widthOf(first));
  }
  return trackX + first.x * trackWidth;
}

function inkSpan(piece: Piece): { left: number; right: number } {
  const width = piece.sprite.displayWidth;
  return {
    left: piece.sprite.x + inkLeft(piece.kind, width),
    right: piece.sprite.x + inkRight(piece.kind, width),
  };
}

function inkRect(
  kind: Piece['kind'],
  center: number,
  bottom: number,
  displayW: number,
  displayH: number,
): InkRect {
  const box = fenceInk(kind);
  const sheet = fenceFrame(kind);
  return scaleInk(
    center,
    bottom,
    displayW,
    displayH,
    sheet.width,
    sheet.height,
    box,
  );
}

function inkLeft(kind: Piece['kind'], displayW: number): number {
  const sheet = fenceFrame(kind);
  return sheetInkLeft(fenceInk(kind), sheet.width, displayW / sheet.width);
}

function inkRight(kind: Piece['kind'], displayW: number): number {
  const sheet = fenceFrame(kind);
  return sheetInkRight(fenceInk(kind), sheet.width, displayW / sheet.width);
}
