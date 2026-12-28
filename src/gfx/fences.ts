import Phaser from 'phaser';
import { circleHitsRect, type FlightBlock } from '../hit';
import { shotFace, type ShotFace } from '../cover';
import { unit } from '../world/village';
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
import { trackScale, wallBottomY, wallTopY, type FrameLayout } from '../layout';
import { readNum } from '../fieldSnapshot';
import { Debris, onFace, type DebrisKind } from './debris';
import { paintSeat } from './seat';

type InkRect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type Piece = FenceMark & {
  id: number;
  hp: number;
  sprite: Phaser.GameObjects.Sprite;
  breaking: boolean;
  gone: boolean;
  /** Кладка на экране. Пустые поля листа сюда не входят. */
  hit: InkRect | null;
};

type PositionedPiece = Piece & { x: number };

/** Горизонтальные границы кладки в единицах дорожки. */
type Section = {
  piece: Piece;
  x: number;
  width: number;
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
  private rows: Section[][] = [];
  private rowWidth = 0;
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
        ...mark,
        id,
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

  noteSections(): Record<string, number> {
    const hp: Record<string, number> = {};
    for (const piece of this.pieces) {
      if ('key' in piece) {
        hp[piece.key] = piece.hp;
      }
    }
    return hp;
  }

  /** Жизни секций. Обновление страницы ставит их до первой отрисовки. */
  recall(hp: number[] | Record<string, number>): void {
    for (const piece of this.pieces) {
      const key = 'key' in piece ? piece.key : piece.id;
      const n = readNum(Array.isArray(hp) ? hp[piece.id] : hp[key]);
      if (n === null) {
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
  opening(view: FrameLayout): number | null {
    const row = this.rows.at(-1);
    if (!row) {
      return null;
    }
    const index = this.rows.length > 1 ? 0 : Math.floor((row.length - 1) / 2);
    const { piece, x, width } = row[index];
    return view.track.worldWidth === undefined
      ? x - width / 2 - inkLeft(piece)
      : x;
  }

  /** При разрушении секции соседние остаются на своих местах в ряду. */
  bind(view: FrameLayout): void {
    const { track } = view;
    const width = track.worldWidth ?? track.width;
    if (width !== this.rowWidth) {
      this.rows = sectionRows(this.pieces, width, track.projected);
      this.rowWidth = width;
    }
    const scale = trackScale(track);
    const bottom = wallBottomY(track);
    const height = Math.max(1, bottom - wallTopY(track));
    for (const row of this.rows) {
      for (const slot of row) {
        const { piece } = slot;
        const sheet = fenceFrame(piece.kind);
        const ink = fenceInk(piece.kind);
        const start = track.x + (slot.x - slot.width / 2) * scale;
        const end = track.x + (slot.x + slot.width / 2) * scale;
        const left = track.projectX?.(start) ?? start;
        const right = track.projectX?.(end) ?? end;
        const center = (left + right) / 2;
        const w = right - left;
        const sx = w / ink.w;
        const sy = height / (track.projected ? ink.h : sheet.height);
        const x = center + (sheet.width / 2 - ink.x - ink.w / 2) * sx;
        const margin = (sheet.height - ink.y - ink.h) * sy;
        const foot = track.projected ? bottom : bottom - margin;
        const sprite = piece.sprite;
        if (piece.gone) {
          sprite.setTexture(fenceRuinKey(piece.kind, piece.id % ruinVariants));
        }
        sprite.setPosition(x, foot + margin);
        sprite.setDisplaySize(sheet.width * sx, sheet.height * sy);
        sprite.setVisible(true);
        piece.hit = piece.gone
          ? null
          : {
              left,
              right,
              top: foot - ink.h * sy,
              bottom: foot,
            };
      }
    }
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
  draw(view: FrameLayout): void {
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
    for (const row of this.rows) {
      const live = row.filter(({ piece }) => piece.gone || !piece.breaking);
      live.forEach(({ piece }, index) => {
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

/** Общие ряды для старта, стыков и опор. Прозрачные поля не входят. */
function sectionRows(
  pieces: Piece[],
  width: number,
  projected = false,
): Section[][] {
  const slots = legacySections(
    pieces.filter((p) => 'x' in p),
    width,
  );
  // Правый ряд раскладываем с последней секции. Сломанные сохраняют место.
  for (const edge of ['left', 'right'] as const) {
    const right = edge === 'right';
    let cursor = right ? width : 0;
    for (const piece of right ? [...pieces].reverse() : pieces) {
      if (!('edge' in piece) || piece.edge !== edge) {
        continue;
      }
      const w = projected ? piece.width / unit : fenceInk(piece.kind).w;
      const x = right ? cursor - w / 2 : cursor + w / 2;
      slots.push({ piece, x, width: w });
      const step = projected ? w : w - 1;
      cursor += right ? -step : step;
    }
  }
  const rows: Section[][] = [];
  for (const slot of slots.sort((a, b) => a.x - b.x)) {
    const row = rows.at(-1);
    const tail = row?.at(-1);
    const left = slot.x - slot.width / 2;
    if (row && tail && left <= tail.x + tail.width / 2 + 2) {
      row.push(slot);
    } else {
      rows.push([slot]);
    }
  }
  return rows;
}

/** Старая разметка задаёт середину листа и нахлёст кладки в одну клетку. */
function legacySections(pieces: PositionedPiece[], width: number): Section[] {
  const groups: PositionedPiece[][] = [];
  for (const piece of [...pieces].sort((a, b) => a.x - b.x)) {
    const group = groups.at(-1);
    const prev = group?.at(-1);
    if (group && prev && sameRow(prev, piece)) {
      group.push(piece);
    } else {
      groups.push([piece]);
    }
  }
  const slots: Section[] = [];
  for (const group of groups) {
    const first = group[0];
    const last = group[group.length - 1];
    let left = first.x * width + inkLeft(first);
    if (last.x >= 1 - inkRight(last) / frame.width - edgeSlack) {
      left = width - 1;
      for (const piece of group) {
        left -= fenceInk(piece.kind).w - 1;
      }
    } else if (first.x <= -inkLeft(first) / frame.width + edgeSlack) {
      left = 0;
    }
    left = Math.round(left);
    for (const piece of group) {
      const w = fenceInk(piece.kind).w;
      slots.push({ piece, x: left + w / 2, width: w });
      left += w - 1;
    }
  }
  return slots;
}

const rowSlack = 0.012;
const edgeSlack = 0.008;

function sameRow(prev: PositionedPiece, next: PositionedPiece): boolean {
  const span = Math.max(fenceInk(prev.kind).w, fenceInk(next.kind).w);
  return next.x - prev.x <= span / frame.width + rowSlack;
}

function inkLeft(piece: Piece): number {
  return fenceInk(piece.kind).x - fenceFrame(piece.kind).width / 2;
}

function inkRight(piece: Piece): number {
  return inkLeft(piece) + fenceInk(piece.kind).w;
}
