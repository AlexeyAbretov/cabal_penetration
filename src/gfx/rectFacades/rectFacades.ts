import Phaser from 'phaser';
import type { GroundAt } from '../../ground';
import type { HpPhase } from '../../fieldSnapshot';
import type { Cover, ShotFace } from '../../cover';
import type { FrameLayout } from '../../layout';
import type { Debris } from '../debris';
import { Houses } from '../houses';
import {
  rectFacadeArches,
  rectFacadeHouses,
  rectFacadeStatues,
  rectFacadeStairs,
  type RectFacadeMark,
} from './mark';
import {
  archFacadeRig,
  type ArchFacadeRig,
  stairFacadeRig,
  type StairFacadeRig,
  statueFacadeRig,
  type StatueFacadeRig,
} from './rig';

/** Прямоугольные фасады: дом, лестница, арка, статуя — один список и keep. */
export class RectFacades {
  private readonly marks: readonly RectFacadeMark[];
  private readonly houses?: Houses;
  private readonly stairs?: StairFacadeRig;
  private readonly arches?: ArchFacadeRig;
  private readonly statues?: StatueFacadeRig;

  constructor(
    scene: Phaser.Scene,
    marks: readonly RectFacadeMark[],
    field: Phaser.GameObjects.Container,
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.marks = marks;
    const houseMarks = rectFacadeHouses(marks);
    const stairMarks = rectFacadeStairs(marks);
    const archMarks = rectFacadeArches(marks);
    const statueMarks = rectFacadeStatues(marks);
    if (houseMarks.length > 0) {
      this.houses = new Houses(scene, houseMarks, field, at, debris, onBreak);
    }
    if (stairMarks.length > 0) {
      this.stairs = stairFacadeRig(
        scene,
        stairMarks,
        field,
        at,
        debris,
        onBreak,
      );
    }
    if (archMarks.length > 0) {
      this.arches = archFacadeRig(scene, archMarks, field, at, debris, onBreak);
    }
    if (statueMarks.length > 0) {
      this.statues = statueFacadeRig(
        scene,
        statueMarks,
        field,
        at,
        debris,
        onBreak,
      );
    }
  }

  note(): HpPhase[] {
    const pools: HpPhase[][] = [
      this.houses?.note() ?? [],
      this.stairs?.note() ?? [],
      this.arches?.note() ?? [],
      this.statues?.note() ?? [],
    ];
    const cursors = [0, 0, 0, 0];
    return this.marks.map((mark) => {
      const slot = bucketIndex(mark.facade);
      const index = cursors[slot]!;
      cursors[slot] = index + 1;
      return pools[slot]![index]!;
    });
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    const rows = data as HpPhase[];
    const buckets: HpPhase[][] = [[], [], [], []];
    let cursor = 0;
    for (const mark of this.marks) {
      const row = rows[cursor];
      cursor += 1;
      if (row === undefined) {
        continue;
      }
      buckets[bucketIndex(mark.facade)]!.push(row);
    }
    if (rows.length === this.marks.length) {
      this.houses?.recall(buckets[0]!);
      this.stairs?.recall(buckets[1]!);
      this.arches?.recall(buckets[2]!);
      this.statues?.recall(buckets[3]!);
      return;
    }
    this.recallLegacyBuckets(rows);
  }

  /** Старая запись: отдельные houses, stairs, arches, statues. */
  private recallLegacyBuckets(rows: HpPhase[]): void {
    let cursor = 0;
    const take = (count: number): HpPhase[] => {
      const slice = rows.slice(cursor, cursor + count);
      cursor += count;
      return slice;
    };
    this.houses?.recall(
      take(this.houses ? rectFacadeHouses(this.marks).length : 0),
    );
    this.stairs?.recall(
      take(this.stairs ? rectFacadeStairs(this.marks).length : 0),
    );
    this.arches?.recall(
      take(this.arches ? rectFacadeArches(this.marks).length : 0),
    );
    this.statues?.recall(
      take(this.statues ? rectFacadeStatues(this.marks).length : 0),
    );
  }

  place(view: FrameLayout): void {
    this.houses?.place(view);
    this.stairs?.place(view);
    this.arches?.place(view);
    this.statues?.place(view);
  }

  step(delta: number): void {
    this.houses?.step(delta);
    this.stairs?.step(delta);
    this.arches?.step(delta);
    this.statues?.step(delta);
  }

  draw(): void {
    this.houses?.draw();
    this.stairs?.draw();
    this.arches?.draw();
    this.statues?.draw();
  }

  faces(amount: number): ShotFace[] {
    return [
      ...(this.houses?.faces(amount) ?? []),
      ...(this.stairs?.faces(amount) ?? []),
      ...(this.arches?.faces(amount) ?? []),
      ...(this.statues?.faces(amount) ?? []),
    ];
  }

  shields(): Cover[] {
    return [
      ...(this.houses?.shields() ?? []),
      ...(this.stairs?.shields() ?? []),
      ...(this.arches?.shields() ?? []),
      ...(this.statues?.shields() ?? []),
    ];
  }

  blast(x: number, y: number): void {
    this.houses?.blast(x, y);
    this.stairs?.blast(x, y);
    this.arches?.blast(x, y);
    this.statues?.blast(x, y);
  }
}

function bucketIndex(facade: RectFacadeMark['facade']): number {
  switch (facade) {
    case 'house':
      return 0;
    case 'stair':
      return 1;
    case 'arch':
      return 2;
    default:
      return 3;
  }
}
