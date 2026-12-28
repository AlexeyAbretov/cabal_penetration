import Phaser from 'phaser';
import type { GroundAt } from '../ground';
import { circleHitsRect, type HitBox } from '../hit';
import { shotFace, type Cover, type ShotFace } from '../cover';
import { beachRock, grenade, rock as rockStats } from '../constants';
import { readNum, readRecord, type RockRow } from '../fieldSnapshot';
import {
  belowHorizon,
  fieldScale,
  fitScale,
  yardX,
  type FrameLayout,
} from '../layout';
import { facetVariant, firmRock, type RockMark } from '../types/index';
import {
  beachContains,
  beachOval,
  beachRuinContains,
  paintBeachRock,
  paintBeachRockRuin,
} from './beachRockDraw';
import { blit, ensureCanvas } from './blit';
import { Debris, onFace } from './debris';
import { fieldBonusAt } from './sheetBreak';
import {
  paintRock,
  paintRockRuin,
  rockBox,
  rockContains,
  rockRuinContains,
} from './rockDraw';
import { seatGap } from './fieldOrder';
import { paintSeat } from './seat';

type Phase = 'up' | 'scrap';

type Stone = {
  root: Phaser.GameObjects.Container;
  /** Земля подошвы. Чуть выше своего камня. */
  seat: Phaser.GameObjects.Graphics;
  image: Phaser.GameObjects.Image;
  scrap: Phaser.GameObjects.Image;
  key: string;
  scrapKey: string;
  mark: RockMark;
  seed: number;
  sole: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  stage: number;
  phase: Phase;
};

/**
 * Камни картинки. Очередь колет, граната разбивает сразу.
 * Попадание сыплет каменной крошкой с места удара. Слом сыплет гуще.
 * Остаётся низкая куча. Подошву закрывает та же земля.
 * Посадка чуть выше своего камня. Ближний камень её закрывает.
 * Полоса та же, что у куста и бунгало: ближняя подошва впереди.
 * facet — валун с гранями: седло, плита, зуб, клин.
 * beach — большой окатанный камень.
 * Бонус берётся из списка картинки.
 * Камень с firm остаётся целым. Пуля и граната его не берут.
 * В список бонусов не входит. Пехоту закрывает.
 */
export class Rocks {
  private readonly stones: Stone[];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly debris: Debris;
  private readonly at: GroundAt;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;

  constructor(
    scene: Phaser.Scene,
    marks: readonly RockMark[],
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.at = at;
    this.debris = debris;
    this.onBreak = onBreak;
    this.stones = marks.map((mark, index) => {
      const stats = rockStatsOf(mark);
      const key = ensureCanvas(scene, `rock-${index}`);
      const scrapKey = ensureCanvas(scene, `rock-ruin-${index}`);
      const image = scene.add
        .image(0, 0, key)
        .setOrigin(0.5, 1)
        .setVisible(false);
      const scrap = scene.add
        .image(0, 0, scrapKey)
        .setOrigin(0.5, 1)
        .setVisible(false);
      const root = scene.add.container(0, 0).setDepth(2.5);
      root.add(scrap);
      root.add(image);
      const seat = scene.add.graphics().setDepth(2.5 + seatGap);
      return {
        root,
        seat,
        image,
        scrap,
        key,
        scrapKey,
        mark,
        seed: markSeed(mark),
        sole: 0,
        w: 0,
        h: 0,
        hp: stats.hp,
        maxHp: stats.hp,
        stage: 0,
        phase: 'up',
      };
    });
  }

  note(): RockRow[] {
    return this.stones.map((stone) => ({
      hp: stone.hp,
      phase: stone.phase === 'scrap' ? 'scrap' : 'up',
    }));
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const stone = this.stones[index];
      const row = readRecord(item);
      if (!stone || !row) {
        return;
      }
      if (row.phase === 'scrap') {
        stone.phase = 'scrap';
        stone.hp = 0;
        return;
      }
      if (row.phase !== 'up') {
        return;
      }
      const hp = readNum(row.hp);
      if (hp === null) {
        return;
      }
      stone.phase = 'up';
      stone.hp = Math.min(stone.maxHp, Math.max(0, hp));
      stone.stage = rockCrackStage(stone.hp, stone.maxHp);
    });
    this.holdFirm();
  }

  place(view: FrameLayout): void {
    this.view = view;
    const field = view.field;
    const fit = fitScale(field);
    for (const stone of this.stones) {
      const sole = Math.round(field.y + belowHorizon(stone.mark.y, field));
      const scale = fieldScale(sole, field) * fit;
      const stats = rockStatsOf(stone.mark);
      const baseW = stone.mark.w ?? stats.width;
      const baseH = stone.mark.h ?? stats.height;
      const w = Math.max(16, Math.round(baseW * scale));
      const h = Math.max(12, Math.round(baseH * scale));
      const resized = w !== stone.w || h !== stone.h;
      stone.sole = sole;
      stone.root.setPosition(field.x + yardX(field, stone.mark.x), sole);
      const depth = 2.5 + sole / 10000;
      stone.root.setDepth(depth);
      stone.seat.setDepth(depth + seatGap);
      if (resized) {
        stone.w = w;
        stone.h = h;
      }
      if (stone.phase === 'up' && (resized || !stone.image.visible)) {
        this.paintStanding(stone);
      }
      if (stone.phase === 'scrap') {
        this.paintRuin(stone);
      }
    }
    this.paintSeats(view);
  }

  step(_delta: number): void {
    return;
  }

  /** Тело камня. Ближний силуэт закрывает его от пули. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const stone of this.stones) {
      if (stone.phase !== 'up' || firmRock(stone.mark)) {
        continue;
      }
      out.push(
        shotFace(
          stone.root,
          bounds(stone),
          (x, y) => stoneSolid(stone, x, y),
          (x, y) => {
            this.wound(stone, amount, x, y, false);
          },
        ),
      );
    }
    return out;
  }

  /** Камень и низкая куча закрывают дальнюю технику по плотным пикселям. */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const stone of this.stones) {
      if (stone.phase === 'up') {
        const box = bounds(stone);
        out.push({
          box,
          sole: box.bottom,
          opaque: (x, y) => stoneScreenSolid(stone, x, y),
        });
        continue;
      }
      if (stone.phase !== 'scrap' || !stone.scrap.visible) {
        continue;
      }
      const rh = ruinHeight(stone);
      const box = bounds(stone, rh);
      out.push({
        box,
        sole: box.bottom,
        opaque: (x, y) => stoneScreenSolid(stone, x, y),
      });
    }
    return out;
  }

  /** Разрыв разбивает камень, чьё тело входит в круг. */
  blast(x: number, y: number): void {
    for (const stone of this.stones) {
      if (
        stone.phase !== 'up' ||
        firmRock(stone.mark) ||
        !circleHitsRect(x, y, grenade.blastRadius, bounds(stone))
      ) {
        continue;
      }
      this.wound(stone, stone.hp, x, y, true);
    }
  }

  /**
   * Прямую подошву закрывает та же земля, что под камнем.
   * Бока, которые не доходят до земли, не сажаются.
   */
  private paintSeats(view: FrameLayout): void {
    for (const stone of this.stones) {
      const gfx = stone.seat;
      gfx.clear();
      const image = stone.phase === 'scrap' ? stone.scrap : stone.image;
      if (!image.visible) {
        continue;
      }
      paintSeat(
        gfx,
        this.scene,
        {
          x: stone.root.x,
          y: stone.root.y,
          displayWidth: image.displayWidth,
          displayHeight: image.displayHeight,
          texture: image.texture,
        },
        view.field,
        view.track,
        3,
        { left: true, right: true, tuft: true },
        this.at,
        2,
      );
    }
  }

  private wound(
    stone: Stone,
    amount: number,
    x: number,
    y: number,
    heavy: boolean,
  ): void {
    if (stone.phase !== 'up' || amount <= 0 || firmRock(stone.mark)) {
      return;
    }
    stone.hp -= amount;
    const killing = stone.hp <= 0;
    this.spray(stone, x, y, heavy || killing);
    if (killing) {
      this.break(stone);
      return;
    }
    const stage = rockCrackStage(stone.hp, stone.maxHp);
    if (stage === stone.stage) {
      return;
    }
    stone.stage = stage;
    this.paintStanding(stone);
  }

  /**
   * Крошка с того места, куда пришёлся удар. Слом сыплет ещё с гребня и боков.
   */
  private spray(stone: Stone, x: number, y: number, heavy: boolean): void {
    const face = bounds(stone);
    const spot = onFace(face, x, y);
    this.debris.burst(spot.x, spot.y, 'stone', heavy, 'field');
    if (!heavy) {
      return;
    }
    for (const along of [0.22, 0.55, 0.82]) {
      const py = face.top + (face.bottom - face.top) * along;
      if (Math.abs(py - spot.y) < 6) {
        continue;
      }
      this.debris.burst(stone.root.x, py, 'stone', false, 'field');
    }
  }

  private break(stone: Stone): void {
    stone.phase = 'scrap';
    stone.image.setVisible(false);
    this.paintRuin(stone);
    const x = stone.root.x;
    const y = stone.sole - stone.h * 0.4;
    const { rx, ry } = fieldBonusAt(
      this.view?.field,
      x,
      y,
      stone.mark.x,
      stone.mark.y,
    );
    this.onBreak(rockStatsOf(stone.mark).score, rx, ry);
    this.refreshSeats();
  }

  private paintStanding(stone: Stone): void {
    if (stone.w < 1 || stone.h < 1) {
      return;
    }
    const pix =
      stone.mark.kind === 'beach'
        ? paintBeachRock(stone.w, stone.h, stone.stage, stone.seed)
        : paintRock(stone.w, stone.h, stone.stage, facetVariant(stone.mark));
    blit(this.scene, stone.key, pix);
    stone.image.setTexture(stone.key);
    stone.image.setDisplaySize(stone.w, stone.h);
    stone.image.setVisible(true);
    stone.scrap.setVisible(false);
  }

  private paintRuin(stone: Stone): void {
    const stats = rockStatsOf(stone.mark);
    const h = Math.max(8, Math.round(stone.h * stats.ruin));
    const pix =
      stone.mark.kind === 'beach'
        ? paintBeachRockRuin(stone.w, h, stone.seed)
        : paintRockRuin(stone.w, h, facetVariant(stone.mark));
    blit(this.scene, stone.scrapKey, pix);
    stone.scrap.setTexture(stone.scrapKey);
    stone.scrap.setDisplaySize(stone.w, h);
    stone.scrap.setVisible(true);
  }

  /** Снимок не оставляет трещин и кучи у камня с firm. */
  private holdFirm(): void {
    let repaint = false;
    for (const stone of this.stones) {
      if (!firmRock(stone.mark)) {
        continue;
      }
      const whole = stone.phase === 'up' && stone.hp === stone.maxHp;
      stone.phase = 'up';
      stone.hp = stone.maxHp;
      stone.stage = 0;
      if (whole || stone.w < 1) {
        continue;
      }
      this.paintStanding(stone);
      repaint = true;
    }
    if (repaint) {
      this.refreshSeats();
    }
  }

  private refreshSeats(): void {
    if (this.view) {
      this.paintSeats(this.view);
    }
  }
}

function stoneSolid(stone: Stone, x: number, y: number): boolean {
  const h = paintHeight(stone);
  const lx = x - (stone.root.x - stone.w / 2);
  const ly = y - (stone.sole - h);
  return stonePixelSolid(stone, lx, ly, h);
}

function stoneScreenSolid(stone: Stone, x: number, y: number): boolean {
  const h = paintHeight(stone);
  const lx = x - (stone.root.x - stone.w / 2);
  const ly = y - (stone.sole - h);
  if (lx < 0 || ly < 0 || lx >= stone.w || ly >= h) {
    return false;
  }
  return stonePixelSolid(stone, lx, ly, h);
}

function stonePixelSolid(
  stone: Stone,
  lx: number,
  ly: number,
  h: number,
): boolean {
  const scrap = stone.phase === 'scrap';
  if (stone.mark.kind === 'beach') {
    if (scrap) {
      return beachRuinContains(stone.w, h, stone.seed, lx, ly);
    }
    return beachContains(stone.w, h, stone.seed, lx, ly);
  }
  const variant = facetVariant(stone.mark);
  if (scrap) {
    return rockRuinContains(stone.w, h, lx, ly, variant);
  }
  return rockContains(stone.w, h, lx, ly, variant);
}

function paintHeight(stone: Stone): number {
  if (stone.phase === 'scrap') {
    return ruinHeight(stone);
  }
  return stone.h;
}

function ruinHeight(stone: Stone): number {
  const stats = rockStatsOf(stone.mark);
  return Math.max(8, Math.round(stone.h * stats.ruin));
}

function bounds(stone: Stone, paintH = stone.h): HitBox {
  if (stone.mark.kind === 'beach') {
    const oval = beachOval(stone.w, paintH, stone.seed);
    const pad = 1.05;
    const cx = stone.root.x - stone.w / 2 + oval.cx;
    const cy = stone.sole - paintH + oval.cy;
    return {
      left: cx - oval.rx * pad,
      right: cx + oval.rx * pad,
      top: Math.max(stone.sole - paintH, cy - oval.ry * pad),
      bottom: stone.sole - 1,
    };
  }
  const box = rockBox(
    stone.w,
    paintH,
    stone.phase === 'scrap',
    facetVariant(stone.mark),
  );
  const ox = stone.root.x - stone.w / 2;
  const oy = stone.sole - paintH;
  return {
    left: ox + box.left,
    right: ox + box.right,
    top: oy + box.top,
    bottom: stone.sole - 1,
  };
}

type RockStats = {
  readonly hp: number;
  readonly score: number;
  readonly width: number;
  readonly height: number;
  readonly ruin: number;
};

function rockStatsOf(mark: RockMark): RockStats {
  if (mark.kind === 'beach') {
    return beachRock;
  }
  return rockStats;
}

function markSeed(mark: RockMark): number {
  return Math.round(mark.x * 1000) * 13 + Math.round(mark.y * 1000);
}

function rockCrackStage(hp: number, maxHp: number): number {
  const lost = maxHp - Math.max(0, hp);
  if (lost >= 6) {
    return 2;
  }
  if (lost >= 3) {
    return 1;
  }
  return 0;
}
