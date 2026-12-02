import Phaser from 'phaser';
import { circleHitsRect } from '../../combat';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import { grenade, palette, shortFence } from '../../constants';
import { readNum, readRecord, type GoneRow } from '../../keep';
import type { GroundAt } from '../../campaign/ground';
import type { ShortMark } from '../../types/shortFence';
import {
  ruinVariants,
  shortFenceBreakKey,
  shortFenceIdleKey,
  shortFenceRuinKey,
} from '../../fenceSheet';
import { fieldScale, fitScale, type FrameLayout } from '../../layout';
import { Debris, onFace } from './debris';
import { paintSeat } from './seat';

type InkRect = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type Run = {
  mark: ShortMark;
  hp: number;
  flash: number;
  alive: boolean;
  breaking: boolean;
  gone: boolean;
  hit: InkRect | null;
  sprites: Phaser.GameObjects.Sprite[];
};

/**
 * Короткий кирпич на траве. Стену у ног не закрывает.
 * Секции одного забора стоят встык и ломаются вместе: доля из списка
 * картинки на весь прогон.
 * После ролика на ширине кладки остаются кучи кирпича. Они пулю не держат.
 * Удар сыплет кирпичную крошку. Подошва на линии прежней кладки, выше низа
 * сцены, чем одиночный лист у стены.
 */
export class ShortFences {
  private readonly runs: Run[];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly seatGfx: Phaser.GameObjects.Graphics;
  private seatSig = '';
  private readonly onBreak: (score: number, rx: number, ry: number) => void;
  private readonly at: GroundAt;

  constructor(
    scene: Phaser.Scene,
    marks: readonly ShortMark[],
    private readonly debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
    at: GroundAt,
  ) {
    this.scene = scene;
    this.seatGfx = scene.add.graphics().setDepth(2.51);
    this.onBreak = onBreak;
    this.at = at;
    this.runs = marks.map((mark) => ({
      mark,
      hp: shortFence.hp,
      flash: 0,
      alive: true,
      breaking: false,
      gone: false,
      hit: null,
      sprites: Array.from({ length: Math.max(1, mark.sections) }, () =>
        scene.add
          .sprite(0, 0, shortFenceIdleKey())
          .setOrigin(0.5, 1)
          .setDepth(2.5)
          .setVisible(false),
      ),
    }));
  }

  note(): GoneRow[] {
    return this.runs.map((run) => ({ hp: run.hp, gone: !run.alive }));
  }

  /** Сломанный забор сразу куча. Ролик слома после обновления не крутится. */
  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const run = this.runs[index];
      const row = readRecord(item);
      if (!run || !row) {
        return;
      }
      if (row.gone === true) {
        run.alive = false;
        run.gone = true;
        run.breaking = false;
        run.hp = 0;
        return;
      }
      const hp = readNum(row.hp);
      if (hp !== null) {
        run.hp = Math.min(shortFence.hp, Math.max(0, hp));
      }
    });
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(delta: number): void {
    for (const run of this.runs) {
      run.flash = Math.max(0, run.flash - delta);
    }
    this.place();
  }

  /** Кладка короткого забора. Ближний силуэт закрывает её от пули. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const run of this.runs) {
      const hit = run.hit;
      const sprite = run.sprites[0];
      if (!run.alive || !hit || !sprite) {
        continue;
      }
      out.push(
        shotFace(
          sprite,
          hit,
          () => true,
          (x, y) => {
            this.wound(run, amount, { x, y });
          },
        ),
      );
    }
    return out;
  }

  /** Целая кладка закрывает пехоту за собой. */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const run of this.runs) {
      if (!run.alive || !run.hit) {
        continue;
      }
      out.push({ box: run.hit, sole: run.hit.bottom });
    }
    return out;
  }

  /** Разрыв снимает забор, чья кладка входит в круг. */
  blast(x: number, y: number): void {
    for (const run of this.runs) {
      const hit = run.hit;
      if (
        !run.alive ||
        !hit ||
        !circleHitsRect(x, y, grenade.blastRadius, hit)
      ) {
        continue;
      }
      this.wound(run, run.hp, { x, y });
    }
  }

  private place(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    const field = view.field;
    const fit = fitScale(field);
    for (const run of this.runs) {
      const sole = Math.round(field.y + field.height - 60 - 2 * fit);
      const scale = fieldScale(sole, field) * fit;
      const displayW = Math.max(1, Math.round(shortFence.width * scale));
      const displayH = Math.max(1, Math.round(shortFence.height * scale));
      const scaleX = displayW / shortFence.width;
      const scaleY = displayH / shortFence.height;
      const pad =
        (shortFence.height - shortFence.ink.y - shortFence.ink.h) * scaleY;
      const ground = Math.round(sole + pad);
      const step = inkStep(scaleX);
      const right =
        field.x + run.mark.x * field.width + run.mark.span * fit + 20 * fit;
      const lastCenter = right - inkRight(scaleX);
      const firstCenter = lastCenter - (run.sprites.length - 1) * step;
      let left = Number.POSITIVE_INFINITY;
      let edge = Number.NEGATIVE_INFINITY;
      let top = Number.POSITIVE_INFINITY;
      let bottom = Number.NEGATIVE_INFINITY;
      for (let i = 0; i < run.sprites.length; i += 1) {
        const sprite = run.sprites[i];
        const x = Math.round(firstCenter + i * step);
        sprite.setPosition(x, ground);
        sprite.setDisplaySize(displayW, displayH);
        sprite.setDepth(2.5 + ground / 10000);
        sprite.setVisible(true);
        if (run.gone) {
          const ruin = shortFenceRuinKey(i % ruinVariants);
          if (sprite.texture.key !== ruin) {
            sprite.setTexture(ruin);
          }
        }
        if (run.flash > 0 && run.alive) {
          sprite.setTint(palette.ink);
        } else {
          sprite.clearTint();
        }
        const box = inkRect(x, ground, displayW, displayH);
        left = Math.min(left, box.left);
        edge = Math.max(edge, box.right);
        top = Math.min(top, box.top);
        bottom = Math.max(bottom, box.bottom);
      }
      run.hit = run.alive ? { left, right: edge, top, bottom } : null;
    }
    this.paintSeats();
  }

  /**
   * Прямой низ закрывает газон. На ролике посадка пропадает, на куче
   * возвращается.
   */
  private paintSeats(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    const sig = this.runs
      .map((run) => {
        if (run.breaking && !run.gone) {
          return '0';
        }
        return run.sprites
          .map((sprite) =>
            [
              sprite.x,
              sprite.y,
              sprite.displayWidth,
              sprite.displayHeight,
            ].join(','),
          )
          .join(',');
      })
      .join('|');
    if (sig === this.seatSig) {
      return;
    }
    this.seatGfx.clear();
    let depth = 2.5;
    let ready = true;
    for (const run of this.runs) {
      if (run.breaking && !run.gone) {
        continue;
      }
      depth = Math.max(depth, run.sprites[0]?.depth ?? depth);
      run.sprites.forEach((sprite, index) => {
        ready =
          paintSeat(
            this.seatGfx,
            this.scene,
            sprite,
            view.field,
            view.track,
            3,
            {
              left: index === 0,
              right: index === run.sprites.length - 1,
              tuft: true,
            },
            this.at,
          ) && ready;
      });
    }
    this.seatGfx.setDepth(depth + 0.002);
    if (ready) {
      this.seatSig = sig;
    }
  }

  private wound(run: Run, amount: number, at: { x: number; y: number }): void {
    if (!run.alive || amount <= 0) {
      return;
    }
    run.hp -= amount;
    run.flash = 70;
    const spot = onFace(run.hit, at.x, at.y);
    if (run.hp > 0) {
      this.debris.burst(spot.x, spot.y, 'brick', false, 'field');
      return;
    }
    run.alive = false;
    run.hit = null;
    run.breaking = true;
    this.debris.burst(spot.x, spot.y, 'brick', true, 'field');
    for (const sprite of run.sprites) {
      const px = sprite.x;
      const py = sprite.y - sprite.displayHeight * 0.35;
      if (Math.hypot(px - spot.x, py - spot.y) < 10) {
        continue;
      }
      this.debris.burst(px, py, 'brick', false, 'field');
    }
    const view = this.view;
    const field = view?.field;
    const rx = field
      ? (spot.x - field.x) / Math.max(1, field.width)
      : run.mark.x;
    const ry = field ? (spot.y - field.y) / Math.max(1, field.height) : 0.7;
    this.onBreak(shortFence.score, rx, ry);
    const key = shortFenceBreakKey();
    for (const sprite of run.sprites) {
      sprite.play(key);
    }
    run.sprites[0]?.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      run.gone = true;
      run.sprites.forEach((sprite, index) => {
        sprite.anims.stop();
        sprite.setTexture(shortFenceRuinKey(index % ruinVariants));
        sprite.setVisible(true);
      });
    });
  }
}

function inkRect(
  center: number,
  ground: number,
  displayW: number,
  displayH: number,
): InkRect {
  const box = shortFence.ink;
  const scaleX = displayW / shortFence.width;
  const scaleY = displayH / shortFence.height;
  return {
    left: center + (box.x - shortFence.width / 2) * scaleX,
    right: center + (box.x + box.w - shortFence.width / 2) * scaleX,
    top: ground - (shortFence.height - box.y) * scaleY,
    bottom: ground - (shortFence.height - box.y - box.h) * scaleY,
  };
}

function inkLeft(scaleX: number): number {
  return (shortFence.ink.x - shortFence.width / 2) * scaleX;
}

function inkRight(scaleX: number): number {
  const box = shortFence.ink;
  return (box.x + box.w - shortFence.width / 2) * scaleX;
}

/**
 * Соседние секции сходятся кладкой. Прозрачные поля наезжают, в стыке нет щели.
 */
function inkStep(scaleX: number): number {
  return inkRight(scaleX) - inkLeft(scaleX) - 1;
}
