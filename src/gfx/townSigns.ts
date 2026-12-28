import Phaser from 'phaser';
import { circleHitsRect, type HitBox } from '../hit';
import { shotFace, type Cover, type ShotFace } from '../cover';
import { grenade, townSign } from '../constants';
import { readNum, readRecord } from '../fieldSnapshot';
import type { TownSignMark, ObjectRow } from '../types';
import {
  belowHorizon,
  fieldScale,
  fitScale,
  yardX,
  type FrameLayout,
} from '../layout';
import { blit, ensureCanvas } from './blit';
import { Debris, onFace } from './debris';
import type { Pix } from './pix';
import {
  paintTownSign,
  tearTownSign,
  type SignHalf,
  type SignHit,
} from './townSignDraw';

type Shard = {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  ang: number;
  spin: number;
  side: -1 | 1;
  live: boolean;
};

type Board = {
  mark: TownSignMark;
  image: Phaser.GameObjects.Image;
  key: string;
  x: number;
  sole: number;
  w: number;
  h: number;
  hp: number;
  stage: number;
  up: boolean;
  sig: string;
  mask: Uint8Array | null;
  salt: number;
  hits: SignHit[];
  shards: Shard[];
};

/**
 * Знаки населённых пунктов. Очередь колет, отверстия остаются в щите.
 * Четыре разрыва роняют щит: он рвётся надвое, половины разлетаются,
 * с разрыва летят искры. Сломанный пулю не держит. Ничего не роняет.
 */
export class TownSigns {
  private readonly boards: Board[];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly field: Phaser.GameObjects.Container;
  private readonly debris: Debris;
  private readonly onScore: (score: number) => void;

  constructor(
    scene: Phaser.Scene,
    marks: readonly TownSignMark[],
    field: Phaser.GameObjects.Container,
    debris: Debris,
    onScore: (score: number) => void,
  ) {
    this.scene = scene;
    this.field = field;
    this.debris = debris;
    this.onScore = onScore;
    this.boards = marks.map((mark, index) => {
      const key = `town-sign-${index}`;
      const image = scene.add
        .image(0, 0, ensureCanvas(scene, key))
        .setOrigin(0.5, 1)
        .setVisible(false);
      field.add(image);
      return {
        mark,
        image,
        key,
        x: 0,
        sole: 0,
        w: 0,
        h: 0,
        hp: townSign.hp,
        stage: 0,
        up: true,
        sig: '',
        mask: null,
        salt: index,
        hits: [],
        shards: [],
      };
    });
  }

  note(): ObjectRow[] {
    return this.boards.map((board) => ({ hp: board.hp, up: board.up }));
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const board = this.boards[index];
      const row = readRecord(item);
      if (!board || !row) {
        return;
      }
      if (row.up === false) {
        board.up = false;
        board.hp = 0;
        board.stage = 4;
        return;
      }
      const hp = readNum(row.hp);
      if (hp === null) {
        return;
      }
      board.up = true;
      board.hp = Math.min(townSign.hp, Math.max(0, hp));
      board.stage = holeStage(board.hp);
    });
  }

  place(view: FrameLayout): void {
    this.view = view;
    const field = view.field;
    for (const board of this.boards) {
      const sole = field.y + belowHorizon(board.mark.y, field);
      const scale = fieldScale(sole, field) * fitScale(field);
      board.x = field.x + yardX(field, board.mark.x);
      board.sole = sole;
      board.image.setPosition(Math.round(board.x), Math.round(board.sole));
      this.stand(board.image, 2.5 + board.sole / 10000);
      if (!board.up) {
        board.image.setVisible(false);
        continue;
      }
      this.paint(board, scale);
    }
  }

  step(delta: number): void {
    for (const board of this.boards) {
      this.fly(board, delta);
    }
  }

  /** Плашка таблички. Пустая клетка пулю не берёт, ближний силуэт закрывает. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const board of this.boards) {
      if (!board.up || !board.mask) {
        continue;
      }
      out.push(
        shotFace(
          board.image,
          body(board),
          (x, y) => solid(board, x, y),
          (x, y) => {
            this.wound(board, amount, x, y);
          },
        ),
      );
    }
    return out;
  }

  shields(): Cover[] {
    const out: Cover[] = [];
    for (const board of this.boards) {
      if (!board.up || !board.mask || board.w < 1) {
        continue;
      }
      const box = body(board);
      out.push({
        box,
        sole: box.bottom,
        opaque: (x, y) => solid(board, x, y),
      });
    }
    return out;
  }

  /** Разрыв снимает долю жизней щита, чей корпус входит в круг. */
  blast(x: number, y: number): void {
    for (const board of this.boards) {
      if (!board.up || board.w < 1) {
        continue;
      }
      if (!circleHitsRect(x, y, grenade.blastRadius, body(board))) {
        continue;
      }
      this.wound(board, townSign.blast, x, y);
    }
  }

  private paint(board: Board, scale: number): void {
    const art = paintTownSign(
      board.mark.text,
      board.mark.strike,
      scale,
      board.stage,
      board.salt,
      board.hits,
      board.mark.post ?? 0,
    );
    const strike = board.mark.strike ? 1 : 0;
    const marks = board.hits
      .map((hit) => `${Math.round(hit.u * 100)}:${Math.round(hit.v * 100)}`)
      .join(',');
    const sig = [
      art.w,
      art.h,
      board.stage,
      strike,
      board.mark.text,
      marks,
    ].join('|');
    board.w = art.w;
    board.h = art.h;
    board.mask = maskOf(art);
    if (sig === board.sig) {
      board.image.setVisible(true);
      return;
    }
    board.sig = sig;
    blit(this.scene, board.key, art);
    board.image.setTexture(board.key);
    board.image.setDisplaySize(art.w, art.h);
    board.image.setVisible(true);
  }

  private wound(board: Board, amount: number, x: number, y: number): void {
    if (!board.up || amount <= 0) {
      return;
    }
    board.hp -= amount;
    const face = body(board);
    const spot = onFace(face, x, y);
    if (board.hp > 0) {
      const stage = holeStage(board.hp);
      const marked = noteHit(board, x, y);
      if (stage !== board.stage || marked) {
        board.stage = stage;
        const field = this.view?.field;
        const scale = field
          ? fieldScale(board.sole, field) * fitScale(field)
          : 1;
        this.paint(board, scale);
      }
      this.debris.burst(spot.x, spot.y, 'spark', false, 'field');
      return;
    }
    board.up = false;
    board.hp = 0;
    board.stage = 4;
    board.image.setVisible(false);
    board.mask = null;
    this.onScore(townSign.score);
    this.rip(board);
    const midY = board.sole - board.h * 0.72;
    this.debris.burst(board.x, midY, 'spark', true, 'field');
    this.debris.burst(board.x - 8, midY + 2, 'spark', true, 'field');
    this.debris.burst(board.x + 8, midY - 2, 'spark', false, 'field');
  }

  private rip(board: Board): void {
    const art = paintTownSign(
      board.mark.text,
      board.mark.strike,
      scaleOf(this.view, board.sole),
      4,
      board.salt,
      board.hits,
      board.mark.post ?? 0,
    );
    const torn = tearTownSign(art);
    if (!torn) {
      return;
    }
    const leftX = board.x - art.w / 2;
    const top = board.sole - art.h;
    this.shard(board, torn.left, leftX, top, -1);
    this.shard(board, torn.right, leftX, top, 1);
  }

  private shard(
    board: Board,
    part: SignHalf,
    leftX: number,
    top: number,
    side: -1 | 1,
  ): void {
    const key = `${board.key}-${side > 0 ? 'r' : 'l'}`;
    blit(this.scene, ensureCanvas(this.scene, key), part.pix);
    const image = this.scene.add
      .image(0, 0, key)
      .setOrigin(0.5, 0.5)
      .setDisplaySize(part.pix.w, part.pix.h);
    this.field.add(image);
    const x = leftX + part.x + part.pix.w / 2;
    const y = top + part.y + part.pix.h / 2;
    const shard: Shard = {
      image,
      x,
      y,
      w: part.pix.w,
      h: part.pix.h,
      vx: side * (90 + Math.random() * 50),
      vy: -(100 + Math.random() * 40),
      ang: 0,
      spin: side * (160 + Math.random() * 80),
      side,
      live: true,
    };
    image.setPosition(Math.round(x), Math.round(y));
    this.stand(image, 2.5 + board.sole / 10000);
    board.shards.push(shard);
  }

  /**
   * Куст стоит на сцене в полосе 2.5. Дети поля с ним не
   * сортируются, поэтому знак выносят в ту же полосу.
   * Ближняя подошва рисуется впереди.
   */
  private stand(image: Phaser.GameObjects.Image, depth: number): void {
    const parent = image.parentContainer;
    if (parent) {
      parent.remove(image);
      this.scene.add.existing(image);
    }
    image.setDepth(depth);
  }

  private fly(board: Board, delta: number): void {
    const dt = delta / 1000;
    for (const shard of board.shards) {
      if (!shard.live) {
        continue;
      }
      shard.vy += 480 * dt;
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      shard.ang += shard.spin * dt;
      const bottom = shard.y + shard.h / 2;
      if (bottom >= board.sole && shard.vy > 0) {
        shard.y = board.sole - shard.h / 2;
        shard.vx = 0;
        shard.vy = 0;
        shard.spin = 0;
        shard.live = false;
        if (Math.abs(shard.ang) < 18) {
          shard.ang = shard.side * 24;
        }
      }
      shard.image.setPosition(Math.round(shard.x), Math.round(shard.y));
      shard.image.setAngle(shard.ang);
    }
  }
}

function scaleOf(view: FrameLayout | null, sole: number): number {
  if (!view) {
    return 1;
  }
  return fieldScale(sole, view.field) * fitScale(view.field);
}

function noteHit(board: Board, x: number, y: number): boolean {
  if (board.w < 1 || board.h < 1) {
    return false;
  }
  const face = body(board);
  const spot = aimedSolid(board, x, y);
  if (!spot) {
    return false;
  }
  const u = (spot.x - face.left) / board.w;
  const v = (spot.y - face.top) / board.h;
  for (const hit of board.hits) {
    const dx = (hit.u - u) * board.w;
    const dy = (hit.v - v) * board.h;
    if (dx * dx + dy * dy < 6.25) {
      return false;
    }
  }
  if (board.hits.length >= 8) {
    board.hits.shift();
  }
  board.hits.push({ u, v });
  return true;
}

/** Пиксель знака под крестом. Пустой центр берёт ближайшую краску. */
function aimedSolid(
  board: Board,
  x: number,
  y: number,
): { x: number; y: number } | null {
  if (solid(board, x, y)) {
    return { x, y };
  }
  const face = body(board);
  let bestX = 0;
  let bestY = 0;
  let best = Infinity;
  for (let py = face.top; py < face.bottom; py += 1) {
    for (let px = face.left; px < face.right; px += 1) {
      const sx = px + 0.5;
      const sy = py + 0.5;
      if (!solid(board, sx, sy)) {
        continue;
      }
      const dx = sx - x;
      const dy = sy - y;
      const dist = dx * dx + dy * dy;
      if (dist >= best) {
        continue;
      }
      best = dist;
      bestX = sx;
      bestY = sy;
    }
  }
  if (best === Infinity) {
    return null;
  }
  return { x: bestX, y: bestY };
}

function holeStage(hp: number): number {
  if (hp >= townSign.hp) {
    return 0;
  }
  const left = hp / townSign.hp;
  if (left > 0.75) {
    return 1;
  }
  if (left > 0.5) {
    return 2;
  }
  if (left > 0.25) {
    return 3;
  }
  return 4;
}

function body(board: Board): HitBox {
  const x = Math.round(board.x);
  const y = Math.round(board.sole);
  return {
    left: x - board.w / 2,
    right: x + board.w / 2,
    top: y - board.h,
    bottom: y,
  };
}

function solid(board: Board, x: number, y: number): boolean {
  const mask = board.mask;
  if (!mask || board.w < 1) {
    return false;
  }
  const face = body(board);
  const lx = Math.floor(x - face.left);
  const ly = Math.floor(y - face.top);
  if (lx < 0 || ly < 0 || lx >= board.w || ly >= board.h) {
    return false;
  }
  return mask[ly * board.w + lx] === 1;
}

function maskOf(pix: Pix): Uint8Array {
  const mask = new Uint8Array(pix.w * pix.h);
  for (let i = 0; i < mask.length; i += 1) {
    if (pix.data[i * 4 + 3]! >= 128) {
      mask[i] = 1;
    }
  }
  return mask;
}
