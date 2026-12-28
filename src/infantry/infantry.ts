import Phaser from 'phaser';
import { circleHitsRect, type FlightArrival, type FlightBlock } from '../hit';
import { readRecord } from '../fieldSnapshot';
import { grenade, infantry } from '../constants';
import { pointHidden, shotFace, type Cover, type ShotFace } from '../cover';
import type { Sparks } from '../gfx/sparks';
import type { FrameLayout } from '../layout';
import type { InfantryGroup } from '../wave';
import type { Corpse } from './corpse';
import { footOf, type Grunt } from './grunt';
import {
  closeQueue,
  dueLanes,
  laggingDepth,
  releaseLane,
  sideLanes,
  type SideLane,
} from './lane';
import { stepLimbs, type Limb } from './limb';
import { marchBounds } from './drySpan';
import type { WaterAt } from '../ground';
import { advanceGrunt, birthGrunt, patrolGrunt } from './march';
import { noteInfantry, recallInfantry, type InfantryNote } from './note';
import { drawBodies } from './paint';
import { placeBodies } from './place';
import { bodyBox, projectedBody, type SheetCache } from './sheet';
import {
  arriveShots,
  clearShots,
  recallShots,
  drawShots,
  launchShot,
  type Shot,
} from './volley';
import { woundGrunt } from './wound';

/**
 * Пехота картинки. Группы описаны в волне: сколько, с какого края, на какой
 * глубине.
 * Левый и правый край выпускают бойцов одновременно. На сцене не больше шести.
 * Между бойцами и между группами одного края пауза случайная.
 * Боец пробегает часть ширины, стреляет одной пулей и снова выбирает сторону.
 * Выстрел и разрыв не берут того, кто закрыт ближним объектом.
 * Пуля кладёт труп на той же глубине. Граната рвёт живую клетку на голову,
 * руки, торс и ноги:
 * куски разлетаются, падают на эту глубину и лежат рядом с лужей. Через три
 * секунды пропадают и труп, и куски, и лужа.
 * Лужа — фигура игры, не клетка листа. В попадание и в предел шести она не
 * входит.
 */
export class Infantry {
  private readonly lanes: SideLane[];
  private units: Grunt[] = [];
  private corpses: Corpse[] = [];
  private limbs: Limb[] = [];
  private incoming: Shot[] = [];
  private clock = 0;
  private held = false;
  private frozen = false;
  /**
   * Где стоял солдат, когда пехота шагала. Пуля в момент выстрела целится сюда.
   */
  private playerX = 0;
  private view: FrameLayout | null = null;
  private readonly sheets: SheetCache;
  private readonly bodies: Phaser.GameObjects.Graphics;
  private readonly sparks: Sparks;
  private readonly onKill: (points: number, rx: number, ry: number) => void;
  private readonly hpMul: number;
  private readonly water: WaterAt | null;

  constructor(
    scene: Phaser.Scene,
    groups: readonly InfantryGroup[],
    sparks: Sparks,
    onKill: (points: number, rx: number, ry: number) => void,
    hpMul = 1,
    water: WaterAt | null = null,
    patrols: readonly { x: number; y: number; turn: number }[] = [],
  ) {
    this.lanes = sideLanes(groups);
    this.units = patrols.map((mark) => patrolGrunt(mark, hpMul));
    this.sparks = sparks;
    this.onKill = onKill;
    this.hpMul = hpMul;
    this.water = water;
    this.sheets = { scene, pixels: new Map(), ink: new Map() };
    this.bodies = scene.add.graphics().setDepth(3);
  }

  /** Босс на кадре: живые стоят, трупы ещё лежат свой срок. */
  hold(): void {
    this.held = true;
    clearShots(this.incoming);
  }

  /** Победа: кадр замер, трупы остаются. */
  freeze(): void {
    this.held = true;
    this.frozen = true;
    clearShots(this.incoming);
  }

  /** Все живые падают, как от пули. */
  slayAlive(): void {
    for (const grunt of this.units) {
      if (!grunt.alive) {
        continue;
      }
      this.wound(grunt, grunt.hp);
    }
    this.units = this.units.filter((grunt) => grunt.alive);
  }

  /** Кто ещё не вышел. Очередь края закрыта. */
  dropQueue(): number {
    return closeQueue(this.lanes);
  }

  /**
   * Глубина выпуска на отстающем краю: волна пошла или уже целиком
   * вышла на поле. Убийства и живая пехота на полосе не считаются.
   */
  spawnWaveDepth(): number {
    return laggingDepth(this.lanes);
  }

  note(): InfantryNote {
    const note = noteInfantry(this.clock, this.lanes, this.units);
    if (this.view?.field.projected) {
      note.shots = this.incoming.map(({ image: _image, ...row }) => row);
    }
    return note;
  }

  /** Восстановление пули не повторяет звук выстрела и выброс гильзы. */
  recall(data: unknown): void {
    const next = recallInfantry(data, this.lanes);
    if (!next) {
      return;
    }
    this.incoming = recallShots(this.sheets.scene, readRecord(data)?.shots);
    if (next.clock !== null) {
      this.clock = next.clock;
    }
    if (next.units !== null) {
      this.units = next.units;
      for (const grunt of this.units) {
        this.syncMarch(grunt);
      }
    }
  }

  bind(view: FrameLayout): void {
    this.view = view;
    // В Г+ вся пехота ближе техники (слой 3), но под пулями (от 3.05).
    this.bodies.setDepth(view.field.projected ? 3.01 : 3);
    for (const grunt of this.units) {
      this.syncMarch(grunt);
    }
    placeBodies(this.units, this.corpses, view);
  }

  step(
    delta: number,
    view: FrameLayout,
    playerX: number,
    covers: readonly Cover[],
  ): void {
    this.view = view;
    this.playerX = playerX;
    if (!this.frozen) {
      this.clock += delta;
      this.corpses = this.corpses.filter(
        (corpse) => this.clock - corpse.born < infantry.corpseMs,
      );
      this.limbs = stepLimbs(this.limbs, delta);
    }
    if (!this.held) {
      for (const grunt of this.units) {
        advanceGrunt(
          grunt,
          delta,
          covers,
          this.view,
          this.sheets,
          (unit, layout) => {
            launchShot(
              this.sheets.scene,
              unit,
              layout,
              this.playerX,
              this.incoming,
            );
          },
        );
      }
      this.units = this.units.filter((grunt) => grunt.alive);
      this.spawn();
    }
    placeBodies(this.units, this.corpses, view);
  }

  /**
   * Пули, которые в этом кадре дошли до точки или раньше упёрлись в кладку.
   * Наклонный отрезок к дыре останавливает соседняя секция.
   */
  arrive(
    delta: number,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): FlightArrival[] {
    if (this.frozen || this.held) {
      return [];
    }
    const flown = arriveShots(this.incoming, delta, view, blocks);
    this.incoming = flown.pending;
    return flown.landed;
  }

  /**
   * Пиксель бойца занимает пулю, только если он нарисован. Ближняя подошва
   * вырезает его так же, как при рисовании. Выше по экрану — дальше.
   */
  faces(amount: number, covers: readonly Cover[]): ShotFace[] {
    const out: ShotFace[] = [];
    for (const grunt of this.units) {
      if (!grunt.alive) {
        continue;
      }
      const mask = this.view?.field.projected
        ? projectedBody(this.sheets, grunt)
        : null;
      const body = mask?.box ?? bodyBox(this.sheets, grunt);
      const foot = footOf(grunt);
      out.push(
        shotFace(
          this.bodies,
          body,
          (x, y) =>
            mask
              ? mask.opaque(x, y) &&
                !pointHidden(
                  Math.floor(x) + 0.5,
                  Math.floor(y) + 0.5,
                  mask.box.bottom,
                  covers,
                )
              : !pointHidden(x, y, foot, covers),
          (x, y) => {
            this.wound(grunt, amount, undefined, x, y);
            this.units = this.units.filter((unit) => unit.alive);
          },
          grunt.y,
        ),
      );
    }
    return out;
  }

  blast(x: number, y: number, covers: readonly Cover[]): void {
    const radius = grenade.blastRadius;
    for (const grunt of this.units) {
      if (!grunt.alive) {
        continue;
      }
      const body = bodyBox(this.sheets, grunt);
      if (!circleHitsRect(x, y, radius, body)) {
        continue;
      }
      const cx = (body.left + body.right) / 2;
      const cy = (body.top + body.bottom) / 2;
      if (pointHidden(cx, cy, footOf(grunt), covers)) {
        continue;
      }
      this.wound(grunt, grunt.hp, { x, y });
    }
    this.units = this.units.filter((grunt) => grunt.alive);
  }

  draw(covers: readonly Cover[]): void {
    drawBodies(
      this.bodies,
      this.units,
      this.corpses,
      this.limbs,
      covers,
      this.sheets,
    );
  }

  drawBullets(
    _gfx: Phaser.GameObjects.Graphics,
    view: FrameLayout,
    blocks: readonly FlightBlock[],
  ): void {
    drawShots(this.incoming, view, blocks);
  }

  private spawn(): void {
    const due = dueLanes(this.lanes, this.clock);
    for (const lane of due) {
      if (this.units.length >= infantry.cap) {
        return;
      }
      const grunt = releaseLane(lane, this.clock, (group) =>
        birthGrunt(group, this.hpMul, {
          view: this.view,
          water: this.water,
        }),
      );
      if (!grunt) {
        continue;
      }
      this.units.push(grunt);
    }
  }

  private syncMarch(grunt: Grunt): void {
    const march = marchBounds(this.view, grunt.lane, this.water);
    grunt.marchL = march.left;
    grunt.marchR = march.right;
    // В снимке Г+ начало первой перебежки лежит за краем окна.
    if (this.view && !this.view.field.projected) {
      grunt.sx = clampRx(grunt.sx, march.left, march.right);
    }
    grunt.tx = clampRx(grunt.tx, march.left, march.right);
  }

  private wound(
    grunt: Grunt,
    amount: number,
    blast?: { x: number; y: number },
    atX?: number,
    atY?: number,
  ): void {
    woundGrunt(
      grunt,
      amount,
      this.sheets,
      this.limbs,
      this.corpses,
      this.sparks,
      this.view,
      this.clock,
      this.onKill,
      blast,
      atX,
      atY,
    );
  }
}

function clampRx(rx: number, left: number, right: number): number {
  return Math.min(right, Math.max(left, rx));
}
