import Phaser from 'phaser';
import { circleHitsRect, type FlightBlock } from '../../combat';
import { shotFace, type ShotFace } from '../../cover';
import { wall } from '../../constants';
import type { GroundAt } from '../../campaign/ground';
import type { FenceMark } from '../../types/fence';
import {
  fenceBreakKey,
  fenceFrame,
  fenceIdleKey,
  fenceInk,
  fenceRuinKey,
  ruinVariants,
} from '../../fenceSheet';
import { wallBottomY, wallTopY, type FrameLayout } from '../../layout';
import { readNum } from '../../keep';
import { Debris, onFace } from './debris';
import { paintSeat } from './seat';

type InkRect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type Piece = {
  id: number;
  run: number;
  edge: FenceMark['edge'];
  share?: number;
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
 * Куча пулю не держит. У картинки свой список кусков.
 * Удар по камню сыплет осколки, по ржавому железу — искры,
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
    this.pieces = [];
    marks.forEach((mark, run) => {
      const count = Math.max(0, Math.floor(mark.count));
      for (let n = 0; n < count; n += 1) {
        const sprite = scene.add
          .sprite(0, 0, fenceIdleKey(mark.kind))
          .setOrigin(0.5, 1)
          .setDepth(3.5)
          .setVisible(false);
        this.pieces.push({
          id: this.pieces.length,
          run,
          edge: mark.edge,
          share: mark.share,
          kind: mark.kind,
          hp: wall.hits,
          sprite,
          breaking: false,
          gone: false,
          hit: null,
        });
      }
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
    const kind =
      piece.kind === 'rust'
        ? 'spark'
        : piece.kind === 'brick'
          ? 'brick'
          : piece.kind === 'wooden'
            ? 'wood'
            : 'stone';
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
   * Где встать в начале картинки: центр первой секции правого куска.
   * Один кусок — его средняя секция. Нет стены — null.
   */
  opening(): number | null {
    const grouped = this.grouped();
    if (grouped.length === 0) {
      return null;
    }
    const run = grouped.length > 1 ? grouped[grouped.length - 1] : grouped[0];
    if (!run || run.length === 0) {
      return null;
    }
    const piece =
      grouped.length > 1 ? run[0] : run[Math.floor((run.length - 1) / 2)];
    return piece?.sprite.x ?? null;
  }

  sync(view: FrameLayout): void {
    const track = view.track;
    const bottom = wallBottomY(track);
    const height = Math.max(1, bottom - wallTopY(track));
    const centers = placeCenters(
      this.grouped(),
      track.x,
      track.x + track.width,
      track.width,
      height,
    );
    for (const piece of this.pieces) {
      const sprite = piece.sprite;
      const sized = pieceSize(piece, track.width, height);
      const x = centers.get(piece.id) ?? sprite.x;
      if (piece.gone) {
        piece.hit = null;
        const ruin = fenceRuinKey(piece.kind, piece.id % ruinVariants);
        if (sprite.texture.key !== ruin) {
          sprite.setTexture(ruin);
        }
        sprite.setPosition(x, bottom);
        sprite.setDisplaySize(sized.width, sized.height);
        sprite.setVisible(true);
        continue;
      }
      sprite.setPosition(x, bottom);
      sprite.setDisplaySize(sized.width, sized.height);
      piece.hit = inkRect(piece.kind, x, bottom, sized.width, sized.height);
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
    for (const run of this.grouped()) {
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

  /** Куски в порядке картинки. Дыра между кусками в стык не входит. */
  private grouped(): Piece[][] {
    const runs: Piece[][] = [];
    for (const piece of this.pieces) {
      const run = runs[piece.run];
      if (run) {
        run.push(piece);
      } else {
        runs[piece.run] = [piece];
      }
    }
    return runs.filter((run) => run.length > 0);
  }
}

/**
 * Ящик 1-4 рисуется шириной своего листа, 64.
 * Высота — как у стены, чтобы подошва села на ту же линию.
 * Остальные секции берут долю дорожки. Пустые поля сдвигает стык.
 */
function pieceSize(
  piece: Piece,
  trackWidth: number,
  height: number,
): { width: number; height: number } {
  const share = piece.share;
  if (share === undefined) {
    return { width: fenceFrame(piece.kind).width, height };
  }
  return {
    width: Math.max(1, trackWidth * share - wall.seam),
    height,
  };
}

/**
 * Кладка соседних секций сходится встык. Ширина кадра та же:
 * сдвигается только середина, прозрачные поля наезжают друг на друга.
 * Кусок у края сцены начинается от этого края.
 */
function placeCenters(
  runs: readonly Piece[][],
  trackX: number,
  trackRight: number,
  trackWidth: number,
  height: number,
): Map<number, number> {
  const centers = new Map<number, number>();
  for (const run of runs) {
    if (run.length === 0) {
      continue;
    }
    const widthOf = (piece: Piece): number =>
      pieceSize(piece, trackWidth, height).width;
    const rel = [0];
    for (let i = 0; i < run.length - 1; i += 1) {
      const right = inkRight(run[i].kind, widthOf(run[i]));
      const left = inkLeft(run[i + 1].kind, widthOf(run[i + 1]));
      rel.push(rel[i] + right - left - 1);
    }
    const first = run[0];
    const last = run[run.length - 1];
    const lastRel = rel[rel.length - 1] ?? 0;
    const origin =
      first.edge === 'start'
        ? trackX - inkLeft(first.kind, widthOf(first))
        : trackRight - inkRight(last.kind, widthOf(last)) - lastRel;
    for (let i = 0; i < run.length; i += 1) {
      centers.set(run[i].id, Math.round(origin + (rel[i] ?? 0)));
    }
  }
  return centers;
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
  const scaleX = displayW / sheet.width;
  const scaleY = displayH / sheet.height;
  return {
    left: center + (box.x - sheet.width / 2) * scaleX,
    right: center + (box.x + box.w - sheet.width / 2) * scaleX,
    top: bottom - (sheet.height - box.y) * scaleY,
    bottom: bottom - (sheet.height - box.y - box.h) * scaleY,
  };
}

function inkLeft(kind: Piece['kind'], displayW: number): number {
  const sheet = fenceFrame(kind);
  return ((fenceInk(kind).x - sheet.width / 2) * displayW) / sheet.width;
}

function inkRight(kind: Piece['kind'], displayW: number): number {
  const box = fenceInk(kind);
  const sheet = fenceFrame(kind);
  return ((box.x + box.w - sheet.width / 2) * displayW) / sheet.width;
}
