import Phaser from 'phaser';
import type { GroundAt } from '../ground';
import { circleHitsRect, type HitBox } from '../combat';
import { shotFace, type Cover, type ShotFace } from '../cover';
import { grenade, ruins as ruinStats } from '../constants';
import { palette } from '../palette';
import { readNum, readRecord, type RuinBlock } from '../fieldSnapshot';
import {
  belowHorizon,
  fieldScale,
  fitScale,
  type FrameLayout,
} from '../layout';
import type { RuinMark } from '../types/ruins';
import { blit, ensureCanvas } from './blit';
import { Debris, onFace } from './debris';
import { paintRuinFacade, paintRuinStub, sliceRuin } from './ruinDraw';
import { paintSeat } from './seat';
import { Pix } from './pix';

type Block = {
  image: Phaser.GameObjects.Image;
  key: string;
  col: number;
  /** Ряд в целом фасаде, снизу. Нарезка от него не едет при падении. */
  home: number;
  /** Клетка опоры: 0 на земле. Пока летит, visual выше. */
  row: number;
  visual: number;
  hp: number;
  alive: boolean;
  flash: number;
};

type Stub = {
  image: Phaser.GameObjects.Image;
  key: string;
  col: number;
  h: number;
};

type Shard = {
  image: Phaser.GameObjects.Image;
  key: string;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  max: number;
};

type Puff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  max: number;
  tone: number;
};

const dustTones = [
  palette.mortar,
  palette.cream,
  palette.brickLite,
  palette.creamDark,
] as const;

type Wall = {
  root: Phaser.GameObjects.Container;
  mark: RuinMark;
  blocks: Block[];
  stubs: Stub[];
  cols: number;
  height: number;
  cell: number;
  sole: number;
};

/**
 * Стена из средних квадратов одного фасада.
 * Очередь колет блок, разрыв его снимает.
 * Снятый разлетается кусками своего фасада и пылью.
 * Блок без нижнего в том же столбце падает, пока не сядет на опору.
 * Пустой столбец оставляет кучу на подошве, как стена. Пулю она не держит.
 * Очки капают за блок. Бонус не роняет. Пустая полоска стену не трогает.
 */
export class Ruins {
  private readonly walls: Wall[];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly seatGfx: Phaser.GameObjects.Graphics;
  private readonly debris: Debris;
  private readonly at: GroundAt;
  private readonly onScore: (score: number) => void;
  private readonly dustGfx: Phaser.GameObjects.Graphics;
  private shards: Shard[] = [];
  private puffs: Puff[] = [];
  private shardSeq = 0;

  constructor(
    scene: Phaser.Scene,
    marks: readonly RuinMark[],
    field: Phaser.GameObjects.Container,
    at: GroundAt,
    debris: Debris,
    onScore: (score: number) => void,
  ) {
    this.scene = scene;
    this.at = at;
    this.debris = debris;
    this.onScore = onScore;
    this.seatGfx = scene.add.graphics().setDepth(1.1);
    this.dustGfx = scene.add.graphics().setDepth(1.3);
    this.walls = marks.map((mark, index) =>
      this.build(scene, field, mark, index),
    );
  }

  note(): RuinBlock[][] {
    return this.walls.map((wall) =>
      wall.blocks.map((block) => ({
        hp: block.alive ? block.hp : 0,
        row: block.row,
      })),
    );
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const wall = this.walls[index];
      if (!wall || !Array.isArray(item)) {
        return;
      }
      if (item.length !== wall.blocks.length) {
        return;
      }
      item.forEach((raw, blockIndex) => {
        const row = readRecord(raw);
        const block = wall.blocks[blockIndex];
        if (!row || !block) {
          return;
        }
        const hp = readNum(row.hp);
        const at = readNum(row.row);
        if (hp === null || at === null) {
          return;
        }
        block.alive = hp > 0;
        block.hp = block.alive ? Math.min(ruinStats.hp, Math.max(0, hp)) : 0;
        block.row = block.alive
          ? Math.min(wall.height - 1, Math.max(0, Math.floor(at)))
          : block.row;
      });
      this.settle(wall, true);
      if (wall.cell > 0) {
        this.layoutBlocks(wall);
      }
    });
    if (this.view) {
      this.paintSeats(this.view);
    }
  }

  place(view: FrameLayout): void {
    this.view = view;
    const field = view.field;
    const fit = fitScale(field);
    for (const wall of this.walls) {
      const sole = Math.round(field.y + belowHorizon(wall.mark.y, field));
      const scale = fieldScale(sole, field) * fit;
      const cell = Math.max(14, Math.round(ruinStats.cell * scale));
      const resized = cell !== wall.cell;
      wall.sole = sole;
      wall.cell = cell;
      wall.root.setPosition(field.x + wall.mark.x * field.width, sole);
      if (resized) {
        this.paintBlocks(wall);
      }
      this.layoutBlocks(wall);
    }
    this.paintSeats(view);
  }

  step(delta: number): void {
    let landed = false;
    const stepPx = (ruinStats.fall * delta) / 1000;
    for (const wall of this.walls) {
      if (wall.cell < 1) {
        continue;
      }
      for (const block of wall.blocks) {
        if (!block.alive) {
          continue;
        }
        block.flash = Math.max(0, block.flash - delta);
        if (block.flash > 0) {
          block.image.setTint(palette.ink);
        } else {
          block.image.clearTint();
        }
        if (block.visual <= block.row) {
          continue;
        }
        const before = block.visual;
        block.visual = Math.max(block.row, before - stepPx / wall.cell);
        this.placeBlock(wall, block);
        if (block.visual <= block.row) {
          landed = true;
        }
      }
    }
    if (landed && this.view) {
      this.paintSeats(this.view);
    }
    this.stepShards(delta);
    this.stepPuffs(delta);
  }

  /** Пыль снятого блока. Куски — отдельные картинки, их рисует сцена. */
  draw(): void {
    const gfx = this.dustGfx;
    gfx.clear();
    for (const puff of this.puffs) {
      const age = 1 - puff.life / puff.max;
      const alpha = age < 0.15 ? age / 0.15 : (1 - age) * 0.85;
      if (alpha <= 0) {
        continue;
      }
      const grown = puff.r * (0.7 + age * 0.6);
      puffDisc(gfx, puff.x, puff.y, grown, puff.tone, alpha);
    }
  }

  /** Квадрат руины. Ближний блок и чужой силуэт закрывают дальний. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const wall of this.walls) {
      if (wall.cell < 1) {
        continue;
      }
      for (const block of wall.blocks) {
        if (!block.alive) {
          continue;
        }
        const face = this.box(wall, block);
        out.push(
          shotFace(
            block.image,
            face,
            () => true,
            (x, y) => {
              if (!this.strike(wall, block, amount, x, y, false)) {
                return;
              }
              this.settle(wall, false);
              this.paintSeatsNow();
            },
          ),
        );
      }
    }
    return out;
  }

  /** Живой блок закрывает пехоту за собой. Дыра уже нет. */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const wall of this.walls) {
      if (wall.cell < 1) {
        continue;
      }
      const sole = wall.sole;
      for (const block of wall.blocks) {
        if (!block.alive) {
          continue;
        }
        const box = this.box(wall, block);
        out.push({ box, sole });
      }
    }
    return out;
  }

  /** Разрыв снимает каждый блок, чьё тело входит в круг. */
  blast(x: number, y: number): void {
    for (const wall of this.walls) {
      if (wall.cell < 1) {
        continue;
      }
      let broke = false;
      for (const block of wall.blocks) {
        if (!block.alive) {
          continue;
        }
        const face = this.box(wall, block);
        if (!circleHitsRect(x, y, grenade.blastRadius, face)) {
          continue;
        }
        if (this.strike(wall, block, grenade.propHits, x, y, true)) {
          broke = true;
        }
      }
      if (!broke) {
        continue;
      }
      this.settle(wall, false);
      this.paintSeatsNow();
    }
  }

  private build(
    scene: Phaser.Scene,
    field: Phaser.GameObjects.Container,
    mark: RuinMark,
    index: number,
  ): Wall {
    const root = scene.add.container(0, 0);
    field.add(root);
    const grid = readGrid(mark.rows);
    const blocks = grid.cells.map((cell, blockIndex) => {
      const key = ensureCanvas(scene, `ruin-${index}-${blockIndex}`);
      const image = scene.add
        .image(0, 0, key)
        .setOrigin(0.5, 1)
        .setVisible(false);
      root.add(image);
      return {
        image,
        key,
        col: cell.col,
        home: cell.row,
        row: cell.row,
        visual: cell.row,
        hp: ruinStats.hp,
        alive: true,
        flash: 0,
      };
    });
    const stubs = Array.from({ length: grid.cols }, (_, col) => {
      const key = ensureCanvas(scene, `ruin-stub-${index}-${col}`);
      const image = scene.add
        .image(0, 0, key)
        .setOrigin(0.5, 1)
        .setVisible(false);
      root.add(image);
      return { image, key, col, h: 0 };
    });
    const wall: Wall = {
      root,
      mark,
      blocks,
      stubs,
      cols: grid.cols,
      height: Math.max(1, grid.height),
      cell: 0,
      sole: 0,
    };
    this.settle(wall, true);
    return wall;
  }

  private strike(
    wall: Wall,
    block: Block,
    amount: number,
    x: number,
    y: number,
    heavy: boolean,
  ): boolean {
    if (!block.alive || amount <= 0) {
      return false;
    }
    block.hp -= amount;
    block.flash = 80;
    const face = this.box(wall, block);
    const spot = onFace(face, x, y);
    const killing = block.hp <= 0;
    if (!killing) {
      this.debris.burst(spot.x, spot.y, 'brick', heavy, 'field');
      return false;
    }
    this.shatter(wall, block, face);
    block.alive = false;
    block.hp = 0;
    block.image.clearTint();
    block.image.setVisible(false);
    this.onScore(ruinStats.score);
    return true;
  }

  /** Квадрат рвётся на четыре куска фасада. Пыль и крошка с того же места. */
  private shatter(wall: Wall, block: Block, face: HitBox): void {
    const cx = (face.left + face.right) / 2;
    const cy = (face.top + face.bottom) / 2;
    this.debris.burst(cx, cy, 'brick', true, 'field');
    this.debris.burst(cx, cy, 'sand', true, 'field');
    this.fling(block, face, cx, cy);
    this.cloud(cx, cy, wall.cell);
  }

  private fling(block: Block, face: HitBox, cx: number, cy: number): void {
    const sheet = sheetOf(this.scene, block.key);
    const wide = face.right - face.left;
    const tall = face.bottom - face.top;
    const span = Math.floor(Math.min(wide, tall));
    const part = Math.floor(span / 2);
    if (!sheet || part < 4) {
      return;
    }
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const pix = cropSheet(sheet, col * part, row * part, part, part);
        if (!pix) {
          continue;
        }
        const key = ensureCanvas(this.scene, `ruin-shard-${this.shardSeq}`);
        this.shardSeq += 1;
        blit(this.scene, key, pix);
        const image = this.scene.add
          .image(
            face.left + (col + 0.5) * part,
            face.top + (row + 1) * part,
            key,
          )
          .setOrigin(0.5, 1)
          .setDisplaySize(part, part)
          .setDepth(1.22);
        const dx = image.x - cx;
        const dy = image.y - part / 2 - cy;
        const reach = Math.hypot(dx, dy) || 1;
        const kick = 70 + Math.random() * 90;
        const life = 460 + Math.random() * 180;
        this.shards.push({
          image,
          key,
          vx: (dx / reach) * kick,
          vy: (dy / reach) * kick - 90 - Math.random() * 70,
          spin: (col === 0 ? -1 : 1) * (160 + Math.random() * 220),
          life,
          max: life,
        });
      }
    }
  }

  private cloud(x: number, y: number, cell: number): void {
    for (let i = 0; i < 4; i += 1) {
      const life = 360 + Math.random() * 180;
      const ang = Math.random() * Math.PI * 2;
      const speed = 10 + Math.random() * 26;
      const tone = dustTones[i % dustTones.length] ?? palette.mortar;
      this.puffs.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 16,
        r: Math.max(6, cell * (0.26 + Math.random() * 0.14)),
        life,
        max: life,
        tone,
      });
    }
  }

  private stepShards(delta: number): void {
    const dt = delta / 1000;
    const next: Shard[] = [];
    for (const shard of this.shards) {
      shard.life -= delta;
      if (shard.life <= 0) {
        shard.image.destroy();
        this.scene.textures.remove(shard.key);
        continue;
      }
      shard.vy += 780 * dt;
      shard.image.x += shard.vx * dt;
      shard.image.y += shard.vy * dt;
      shard.image.angle += shard.spin * dt;
      const k = shard.life / shard.max;
      shard.image.setAlpha(k > 0.4 ? 1 : k / 0.4);
      next.push(shard);
    }
    this.shards = next;
  }

  private stepPuffs(delta: number): void {
    const dt = delta / 1000;
    const next: Puff[] = [];
    for (const puff of this.puffs) {
      puff.life -= delta;
      if (puff.life <= 0) {
        continue;
      }
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      puff.vy -= 12 * dt;
      next.push(puff);
    }
    this.puffs = next;
  }

  /**
   * Живые блоки столбца садятся подряд снизу.
   * snap ставит картинку сразу. Иначе она доезжает в step.
   */
  private settle(wall: Wall, snap: boolean): void {
    for (let col = 0; col < wall.cols; col += 1) {
      const stack = wall.blocks
        .filter((block) => block.alive && block.col === col)
        .sort((a, b) => a.row - b.row || a.visual - b.visual);
      stack.forEach((block, index) => {
        block.row = index;
        if (snap) {
          block.visual = index;
        }
      });
    }
    this.syncStubs(wall);
  }

  private paintBlocks(wall: Wall): void {
    const face = paintRuinFacade(wall.cols, wall.height, wall.cell);
    for (const block of wall.blocks) {
      const x = block.col * wall.cell;
      const y = (wall.height - 1 - block.home) * wall.cell;
      blit(this.scene, block.key, sliceRuin(face, x, y, wall.cell));
      block.image.setTexture(block.key);
    }
    const stubH = Math.max(8, Math.round(wall.cell * ruinStats.stub));
    for (const stub of wall.stubs) {
      stub.h = stubH;
      const art = paintRuinStub(wall.cell, stubH, stub.col % 2);
      blit(this.scene, stub.key, art);
      stub.image.setTexture(stub.key);
      stub.image.setDisplaySize(wall.cell, stubH);
    }
  }

  private layoutBlocks(wall: Wall): void {
    for (const block of wall.blocks) {
      this.placeBlock(wall, block);
    }
    this.syncStubs(wall);
  }

  /** Куча стоит на подошве, только если в столбце не осталось блоков. */
  private syncStubs(wall: Wall): void {
    if (wall.cell < 1) {
      return;
    }
    const left = -Math.floor((wall.cols * wall.cell) / 2);
    for (const stub of wall.stubs) {
      const empty = !wall.blocks.some(
        (block) => block.alive && block.col === stub.col,
      );
      stub.image.setPosition(left + stub.col * wall.cell + wall.cell / 2, 0);
      if (stub.h > 0) {
        stub.image.setDisplaySize(wall.cell, stub.h);
      }
      stub.image.setVisible(empty);
    }
  }

  private placeBlock(wall: Wall, block: Block): void {
    const left = -Math.floor((wall.cols * wall.cell) / 2);
    block.image.setPosition(
      left + block.col * wall.cell + wall.cell / 2,
      -block.visual * wall.cell,
    );
    block.image.setDisplaySize(wall.cell, wall.cell);
    block.image.setVisible(block.alive);
  }

  private box(wall: Wall, block: Block): HitBox {
    const x = wall.root.x + block.image.x;
    const bottom = wall.root.y + block.image.y;
    const half = wall.cell / 2;
    return {
      left: x - half,
      right: x + half,
      top: bottom - wall.cell,
      bottom,
    };
  }

  private paintSeatsNow(): void {
    if (this.view) {
      this.paintSeats(this.view);
    }
  }

  /** Подошву закрывает земля только у блока, который уже стоит на ней. */
  private paintSeats(view: FrameLayout): void {
    this.seatGfx.clear();
    for (const wall of this.walls) {
      const seated = seatsOf(wall);
      const first = seated[0];
      if (!first) {
        continue;
      }
      let min = first.col;
      let max = min;
      for (const seat of seated) {
        if (seat.col < min) {
          min = seat.col;
        }
        if (seat.col > max) {
          max = seat.col;
        }
      }
      for (const seat of seated) {
        paintSeat(
          this.seatGfx,
          this.scene,
          {
            x: wall.root.x + seat.image.x,
            y: wall.root.y + seat.image.y,
            displayWidth: seat.image.displayWidth,
            displayHeight: seat.image.displayHeight,
            texture: seat.image.texture,
          },
          view.field,
          view.track,
          3,
          {
            left: seat.col === min,
            right: seat.col === max,
            tuft: seat.col === min || seat.col === max,
          },
          this.at,
          2,
        );
      }
    }
  }
}

function resting(block: Block): boolean {
  return block.alive && block.row === 0 && block.visual <= block.row + 0.04;
}

type Seat = { col: number; image: Phaser.GameObjects.Image };

/** Блок на земле и куча пустого столбца. Оба сидят в подошве. */
function seatsOf(wall: Wall): Seat[] {
  const seats: Seat[] = [];
  for (const block of wall.blocks) {
    if (!resting(block)) {
      continue;
    }
    seats.push({ col: block.col, image: block.image });
  }
  for (const stub of wall.stubs) {
    if (!stub.image.visible) {
      continue;
    }
    seats.push({ col: stub.col, image: stub.image });
  }
  return seats;
}

type Cell = { col: number; row: number };

function readGrid(rows: readonly string[]): {
  cols: number;
  height: number;
  cells: Cell[];
} {
  const cols = rows.reduce((n, row) => Math.max(n, row.length), 0);
  const height = rows.length;
  const cells: Cell[] = [];
  for (let r = 0; r < height; r += 1) {
    const line = rows[r] ?? '';
    const fromBottom = height - 1 - r;
    for (let c = 0; c < cols; c += 1) {
      const ch = line[c] ?? '.';
      if (ch === '.' || ch === ' ') {
        continue;
      }
      cells.push({ col: c, row: fromBottom });
    }
  }
  return { cols, height, cells };
}

function sheetOf(scene: Phaser.Scene, key: string): ImageData | null {
  if (!scene.textures.exists(key)) {
    return null;
  }
  const image = scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
  if (typeof image.getContext !== 'function') {
    return null;
  }
  const ctx = image.getContext('2d');
  if (!ctx || image.width < 2 || image.height < 2) {
    return null;
  }
  return ctx.getImageData(0, 0, image.width, image.height);
}

function cropSheet(
  src: ImageData,
  x: number,
  y: number,
  w: number,
  h: number,
): Pix | null {
  if (x < 0 || y < 0 || x + w > src.width || y + h > src.height) {
    return null;
  }
  const pix = new Pix(w, h);
  const row = src.width * 4;
  const span = w * 4;
  for (let yy = 0; yy < h; yy += 1) {
    const from = (y + yy) * row + x * 4;
    pix.data.set(src.data.subarray(from, from + span), yy * span);
  }
  return pix;
}

function puffDisc(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  r: number,
  color: number,
  alpha: number,
): void {
  if (r < 1.5 || alpha <= 0) {
    return;
  }
  const r2 = r * r;
  const y0 = Math.floor(cy - r);
  const y1 = Math.ceil(cy + r);
  gfx.fillStyle(color, alpha);
  for (let y = y0; y <= y1; y += 1) {
    const dy = y + 0.5 - cy;
    const half = Math.sqrt(Math.max(0, r2 - dy * dy));
    const x0 = Math.floor(cx - half);
    const x1 = Math.ceil(cx + half);
    if (x1 > x0) {
      gfx.fillRect(x0, y, x1 - x0, 1);
    }
  }
}
