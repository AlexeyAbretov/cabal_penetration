import Phaser from 'phaser';
import type { GroundAt } from '../../ground';
import type { HpPhase } from '../../fieldSnapshot';
import type { Cover, ShotFace } from '../../cover';
import type { FrameLayout } from '../../layout';
import type { Debris } from '../debris';
import { Kilns } from '../kilns';
import { RectFacades } from '../rectFacades';
import {
  fieldFacadeKilns,
  fieldFacadeRects,
  type FieldFacadeMark,
} from './mark';

/** Дома, лестницы, арки, статуи и печи — один keep и порядок марок. */
export class FieldFacades {
  private readonly marks: readonly FieldFacadeMark[];
  private readonly rects?: RectFacades;
  private readonly kilns?: Kilns;

  constructor(
    scene: Phaser.Scene,
    marks: readonly FieldFacadeMark[],
    field: Phaser.GameObjects.Container,
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.marks = marks;
    const rectMarks = fieldFacadeRects(marks);
    const kilnMarks = fieldFacadeKilns(marks);
    if (rectMarks.length > 0) {
      this.rects = new RectFacades(
        scene,
        rectMarks,
        field,
        at,
        debris,
        onBreak,
      );
    }
    if (kilnMarks.length > 0) {
      this.kilns = new Kilns(scene, kilnMarks, at, debris, onBreak);
    }
  }

  note(): HpPhase[] {
    const rectRows = this.rects?.note() ?? [];
    const kilnRows = this.kilns?.note() ?? [];
    let rectIndex = 0;
    let kilnIndex = 0;
    return this.marks.map((mark) => {
      if (mark.facade === 'kiln') {
        const row = kilnRows[kilnIndex]!;
        kilnIndex += 1;
        return row;
      }
      const row = rectRows[rectIndex]!;
      rectIndex += 1;
      return row;
    });
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    const rows = data as HpPhase[];
    const rectCount = fieldFacadeRects(this.marks).length;
    const kilnCount = fieldFacadeKilns(this.marks).length;
    if (rows.length === this.marks.length) {
      this.recallInterleaved(rows);
      return;
    }
    if (rows.length === rectCount + kilnCount) {
      this.rects?.recall(rows.slice(0, rectCount));
      this.kilns?.recall(rows.slice(rectCount));
      return;
    }
    if (rectCount > 0) {
      this.rects?.recall(rows);
    }
  }

  private recallInterleaved(rows: HpPhase[]): void {
    const rectBucket: HpPhase[] = [];
    const kilnBucket: HpPhase[] = [];
    let cursor = 0;
    for (const mark of this.marks) {
      const row = rows[cursor];
      cursor += 1;
      if (row === undefined) {
        continue;
      }
      if (mark.facade === 'kiln') {
        kilnBucket.push(row);
      } else {
        rectBucket.push(row);
      }
    }
    this.rects?.recall(rectBucket);
    this.kilns?.recall(kilnBucket);
  }

  place(view: FrameLayout): void {
    this.rects?.place(view);
    this.kilns?.place(view);
  }

  step(delta: number): void {
    this.rects?.step(delta);
    this.kilns?.step(delta);
  }

  draw(): void {
    this.rects?.draw();
    this.kilns?.draw();
  }

  faces(amount: number): ShotFace[] {
    return [
      ...(this.rects?.faces(amount) ?? []),
      ...(this.kilns?.faces(amount) ?? []),
    ];
  }

  shields(): Cover[] {
    return [...(this.rects?.shields() ?? []), ...(this.kilns?.shields() ?? [])];
  }

  blast(x: number, y: number): void {
    this.rects?.blast(x, y);
    this.kilns?.blast(x, y);
  }
}
