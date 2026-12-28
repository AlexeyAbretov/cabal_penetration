import Phaser from 'phaser';
import { circleHitsRect } from '../hit';
import { shotFace, type Cover, type ShotFace } from '../cover';
import { grenade, sandbag } from '../constants';
import type { GroundAt } from '../ground';
import type { SandbagMark } from '../types/index';
import {
  ruinVariants,
  sandbagBreakKey,
  sandbagIdleKey,
  sandbagRuinKey,
} from '../sandbagSheet';
import { fieldScale, fitScale, type FrameLayout } from '../layout';
import { groundScale } from '../world/village';
import { Debris, onFace } from './debris';
import { inkRect as scaleInk } from './inkBox';
import { paintSeat } from './seat';
import {
  fieldBonusAt,
  noteGoneRow,
  playSheetBreak,
  recallGoneRow,
} from './sheetBreak';

type InkRect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type Pile = {
  mark: SandbagMark;
  hp: number;
  alive: boolean;
  breaking: boolean;
  gone: boolean;
  hit: InkRect | null;
  variant: number;
  sprite: Phaser.GameObjects.Sprite;
  seat: Phaser.GameObjects.Graphics;
  seatSig: string;
};

/**
 * Мешки на дороге. Стену у ног не закрывают.
 * Секции одного блокпоста стоят рядом и ломаются по одной.
 * После ролика на ширине секции остаётся куча песка. Она пулю не держит.
 * Удар поднимает песчаную пыль. Разрушение берёт долю из списка картинки.
 */
export class Sandbags {
  private readonly piles: Pile[];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;
  private readonly at: GroundAt;

  constructor(
    scene: Phaser.Scene,
    marks: readonly SandbagMark[],
    private readonly debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
    at: GroundAt,
  ) {
    this.scene = scene;
    this.onBreak = onBreak;
    this.at = at;
    this.piles = marks.map((mark, index) => ({
      mark,
      hp: sandbag.hp,
      alive: true,
      breaking: false,
      gone: false,
      hit: null,
      variant: index % ruinVariants,
      sprite: scene.add
        .sprite(0, 0, sandbagIdleKey())
        .setOrigin(0.5, 1)
        .setDepth(2.5)
        .setVisible(false),
      seat: scene.add.graphics().setDepth(2.51),
      seatSig: '',
    }));
  }

  note() {
    return noteGoneRow(this.piles);
  }

  recall(data: unknown): void {
    recallGoneRow(this.piles, data, sandbag.hp);
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(_delta: number): void {
    this.place();
  }

  /** Кладка мешков. Ближний силуэт закрывает её от пули. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const pile of this.piles) {
      const hit = pile.hit;
      if (!pile.alive || !hit) {
        continue;
      }
      out.push(
        shotFace(
          pile.sprite,
          hit,
          () => true,
          (x, y) => {
            this.wound(pile, amount, { x, y });
          },
        ),
      );
    }
    return out;
  }

  /** Целые мешки закрывают пехоту за собой. */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const pile of this.piles) {
      if (!pile.alive || !pile.hit) {
        continue;
      }
      out.push({ box: pile.hit, sole: pile.hit.bottom });
    }
    return out;
  }

  /** Разрыв снимает кучу, чья кладка входит в круг. */
  blast(x: number, y: number): void {
    for (const pile of this.piles) {
      const hit = pile.hit;
      if (
        !pile.alive ||
        !hit ||
        !circleHitsRect(x, y, grenade.blastRadius, hit)
      ) {
        continue;
      }
      this.wound(pile, pile.hp, { x, y });
    }
  }

  private place(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    const field = view.field;
    const fit = fitScale(field);
    for (const pile of this.piles) {
      const sprite = pile.sprite;
      const anchor = field.y + pile.mark.y * field.height;
      const scale = field.projected
        ? groundScale(anchor, field)
        : fieldScale(anchor, field) * fit;
      const displayW = Math.max(1, Math.round(sandbag.width * scale));
      const displayH = Math.max(1, Math.round(sandbag.height * scale));
      const scaleY = displayH / sandbag.height;
      // Г+ задаёт низ кладки, исходная сцена — середину видимых мешков.
      const lift =
        sandbag.height -
        sandbag.ink.y -
        (field.projected ? sandbag.ink.h : sandbag.ink.h / 2);
      const ground = Math.round(anchor + lift * scaleY);
      const x = Math.round(
        field.x + pile.mark.x * field.width + (pile.mark.dx ?? 0) * scale,
      );
      sprite.setPosition(x, ground);
      sprite.setDisplaySize(displayW, displayH);
      sprite.setDepth(2.5 + ground / 10000);
      sprite.setVisible(true);
      if (pile.gone && sprite.texture.key !== sandbagRuinKey(pile.variant)) {
        sprite.setTexture(sandbagRuinKey(pile.variant));
      }
      pile.hit = pile.alive ? inkRect(x, ground, displayW, displayH) : null;
      this.seatPile(pile, displayW, displayH);
    }
  }

  /**
   * Ровный низ закрывает дорога. На ролике посадка пропадает, на куче
   * возвращается.
   */
  private seatPile(pile: Pile, displayW: number, displayH: number): void {
    const view = this.view;
    if (!view) {
      return;
    }
    const sprite = pile.sprite;
    const bursting = pile.breaking && !pile.gone;
    const sig = bursting
      ? ''
      : `${sprite.x},${sprite.y},${displayW},${displayH}`;
    if (sig === pile.seatSig) {
      return;
    }
    pile.seat.clear();
    if (!sig) {
      pile.seatSig = sig;
      return;
    }
    pile.seat.setDepth(sprite.depth + 0.002);
    const ready = paintSeat(
      pile.seat,
      this.scene,
      sprite,
      view.field,
      view.track,
      2,
      {
        left: true,
        right: true,
        tuft: true,
      },
      this.at,
    );
    if (ready) {
      pile.seatSig = sig;
    }
  }

  private wound(
    pile: Pile,
    amount: number,
    at: { x: number; y: number },
  ): void {
    if (!pile.alive || amount <= 0) {
      return;
    }
    pile.hp -= amount;
    const spot = onFace(pile.hit, at.x, at.y);
    if (pile.hp > 0) {
      this.debris.burst(spot.x, spot.y, 'sand', false, 'field');
      return;
    }
    pile.alive = false;
    pile.hit = null;
    pile.breaking = true;
    this.debris.burst(spot.x, spot.y, 'sand', true, 'field');
    const { rx, ry } = fieldBonusAt(
      this.view?.field,
      spot.x,
      spot.y,
      pile.mark.x,
      pile.mark.y,
    );
    this.onBreak(sandbag.score, rx, ry);
    playSheetBreak(
      pile.sprite,
      sandbagBreakKey(),
      sandbagRuinKey(pile.variant),
      () => {
        pile.gone = true;
      },
    );
  }
}

function inkRect(
  center: number,
  ground: number,
  displayW: number,
  displayH: number,
): InkRect {
  return scaleInk(
    center,
    ground,
    displayW,
    displayH,
    sandbag.width,
    sandbag.height,
    sandbag.ink,
  );
}
