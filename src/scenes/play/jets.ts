import Phaser from 'phaser';
import { circleHitsRect, type HitBox } from '../../combat';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import { grenade, jet as jetSpec, palette, transport } from '../../constants';
import { readNum, readRecord, type JetHit, type JetRow } from '../../keep';
import type { JetKind, JetMark } from '../../types/jet';
import { belowHorizon, type FrameLayout } from '../../layout';
import type { Debris } from './debris';
import { jetDeathBlast } from './jetBlast';
import { jetArt } from './jetSheet';
import { fitJetSheet, stampJet } from './jetSkin';
import { SheetBurn } from './sheetBurn';
import { copySkin, solidSeat, type Skin } from './skin';

type Plane = {
  mark: JetMark;
  index: number;
  image: Phaser.GameObjects.Image;
  skinKey: string;
  wholeKey: string;
  wreckKey: string;
  skin: Skin;
  rx: number;
  ry: number;
  score: number;
  maxHp: number;
  hp: number;
  flash: number;
  up: boolean;
  x: number;
  sole: number;
  w: number;
  h: number;
  hits: JetHit[];
  /** Попадания пули. След садится на каждое десятое. */
  shots: number;
};

/** Десятое попадание пули: дыра в точке удара и вмятина рядом. */
const bulletPair: readonly { du: number; dv: number; hole: boolean }[] = [
  { du: 0, dv: 0, hole: true },
  { du: 0.045, dv: -0.07, hole: false },
];

const cluster: readonly { du: number; dv: number; hole: boolean }[] = [
  { du: 0, dv: 0, hole: true },
  { du: 0.045, dv: -0.08, hole: false },
  { du: -0.04, dv: 0.06, hole: true },
  { du: 0.03, dv: 0.1, hole: false },
  { du: -0.05, dv: -0.04, hole: true },
];

/**
 * Самолёты площадки: лёгкие и транспорт. Очередь сыплет искры.
 * Отверстие и вмятина — каждое десятое попадание пули.
 * Разрыв снимает долю жизней.
 * На нуле — два клуба, затем остов
 * и несколько очагов с дымом.
 * Очки и доля из списка картинки — в момент слома.
 * Сломанный пулю не держит. Лист своими пикселями, глубина его не уменьшает.
 */
export class Jets {
  private readonly planes: Plane[];
  private readonly scene: Phaser.Scene;
  private readonly debris: Debris;
  private readonly fire: SheetBurn;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;

  constructor(
    scene: Phaser.Scene,
    marks: readonly JetMark[],
    field: Phaser.GameObjects.Container,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.debris = debris;
    this.onBreak = onBreak;
    this.fire = new SheetBurn(scene, 1.18);
    this.planes = marks.map((mark, index) => {
      const art = jetArt(mark.kind, mark.face);
      const wholeKey = sheetKey(scene, mark.kind, art.whole.key);
      const wreckKey = sheetKey(scene, mark.kind, art.wreck.key);
      const skinKey = `jet-skin-${index}`;
      const skin = copySkin(scene, wholeKey, skinKey);
      const spec = planeSpec(mark.kind);
      const image = scene.add
        .image(0, 0, skinKey)
        .setOrigin(0.5, 1)
        .setVisible(false);
      return {
        mark,
        index,
        image,
        skinKey,
        wholeKey,
        wreckKey,
        skin,
        rx: mark.x,
        ry: mark.y,
        score: mark.score ?? spec.score,
        maxHp: spec.hp,
        hp: spec.hp,
        flash: 0,
        up: true,
        x: 0,
        sole: 0,
        w: 0,
        h: 0,
        hits: [],
        shots: 0,
      };
    });
    const order = [...this.planes].sort((a, b) => a.ry - b.ry);
    for (const plane of order) {
      field.add(plane.image);
    }
  }

  note(): JetRow[] {
    return this.planes.map((plane) => ({
      hp: plane.hp,
      up: plane.up,
      hits: plane.hits.map((hit) => ({ ...hit })),
      shots: plane.shots,
    }));
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const plane = this.planes[index];
      const row = readRecord(item);
      if (!plane || !row) {
        return;
      }
      const hp = readNum(row.hp);
      if (row.up === false || (hp !== null && hp <= 0)) {
        plane.up = false;
        plane.hp = 0;
        plane.hits = readHits(row.hits);
        plane.shots = readShots(row.shots);
        return;
      }
      plane.up = true;
      plane.hp =
        hp === null ? plane.maxHp : Math.min(plane.maxHp, Math.max(0, hp));
      plane.hits = readHits(row.hits);
      plane.shots = readShots(row.shots);
      this.replay(plane);
    });
  }

  place(view: FrameLayout): void {
    const field = view.field;
    for (const plane of this.planes) {
      const sole = field.y + belowHorizon(plane.ry, field);
      plane.x = field.x + plane.rx * field.width;
      plane.sole = sole;
      plane.image.setPosition(Math.round(plane.x), Math.round(plane.sole));
      this.fit(plane);
      if (!plane.up) {
        this.light(plane);
      }
    }
  }

  step(delta: number): void {
    for (const plane of this.planes) {
      plane.flash = Math.max(0, plane.flash - delta);
      if (!plane.up) {
        continue;
      }
      if (plane.flash > 0) {
        plane.image.setTint(palette.sparkLite);
      } else {
        plane.image.clearTint();
      }
    }
    this.fire.step(delta);
  }

  draw(): void {
    this.fire.draw();
  }

  /** Плотный пиксель. Ближний силуэт закрывает. Сломанный пулю не берёт. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const plane of this.planes) {
      if (!plane.up || plane.w < 1) {
        continue;
      }
      out.push(
        shotFace(
          plane.image,
          body(plane),
          (x, y) => solid(plane, x, y),
          (x, y) => {
            this.wound(plane, amount, x, y);
          },
        ),
      );
    }
    return out;
  }

  shields(): Cover[] {
    const out: Cover[] = [];
    for (const plane of this.planes) {
      if (!plane.up || plane.w < 1) {
        continue;
      }
      const box = body(plane);
      out.push({
        box,
        sole: box.bottom,
        opaque: (x, y) => solid(plane, x, y),
      });
    }
    return out;
  }

  /** Разрыв снимает долю жизней, если металл входит в круг. */
  blast(x: number, y: number): void {
    for (const plane of this.planes) {
      if (!plane.up || plane.w < 1) {
        continue;
      }
      if (!metalInCircle(plane, x, y, grenade.blastRadius)) {
        continue;
      }
      this.wound(plane, jetSpec.blast, x, y);
    }
  }

  private replay(plane: Plane): void {
    plane.skin = copySkin(this.scene, plane.wholeKey, plane.skinKey);
    for (const hit of plane.hits) {
      stampJet(
        this.scene,
        plane.skinKey,
        plane.skin.mask,
        hit.u,
        hit.v,
        hit.hole,
      );
    }
  }

  /** Лист своими пикселями. Глубина его не уменьшает. */
  private fit(plane: Plane): void {
    const key = plane.up ? plane.skinKey : plane.wreckKey;
    const tex = this.scene.textures.get(key);
    const src = tex.getSourceImage() as { width: number; height: number };
    plane.w = Math.max(1, src.width);
    plane.h = Math.max(1, src.height);
    plane.image.setTexture(key);
    plane.image.setDisplaySize(plane.w, plane.h);
    plane.image.setVisible(true);
  }

  private wound(plane: Plane, amount: number, x: number, y: number): void {
    if (!plane.up || amount <= 0) {
      return;
    }
    plane.hp -= amount;
    plane.flash = 70;
    if (plane.hp > 0) {
      this.scar(plane, x, y, amount >= jetSpec.blast);
      return;
    }
    plane.hp = 0;
    plane.up = false;
    plane.image.clearTint();
    this.fit(plane);
    this.boom(plane);
    this.light(plane);
    this.onBreak(plane.score, plane.rx, plane.ry);
  }

  private scar(plane: Plane, x: number, y: number, heavy: boolean): void {
    const uv = this.texel(plane, x, y);
    if (!uv) {
      return;
    }
    if (!heavy) {
      plane.shots += 1;
      if (plane.shots % jetSpec.holeEvery !== 0) {
        this.spark(plane, uv.u, uv.v, false);
        return;
      }
    }
    const spots = heavy ? cluster : bulletPair;
    let sparked = false;
    for (const spot of spots) {
      const seat = solidSeat(
        plane.skin.mask,
        plane.skin.w,
        plane.skin.h,
        clamp01(uv.u + spot.du),
        clamp01(uv.v + spot.dv),
      );
      if (!seat) {
        continue;
      }
      if (plane.hits.length >= 240) {
        break;
      }
      plane.hits.push({ u: seat.u, v: seat.v, hole: spot.hole });
      stampJet(
        this.scene,
        plane.skinKey,
        plane.skin.mask,
        seat.u,
        seat.v,
        spot.hole,
      );
      if (!sparked) {
        sparked = true;
        const at = worldOf(plane, seat.u, seat.v);
        this.debris.burst(at.x, at.y, 'spark', heavy, 'field');
      }
    }
  }

  /** Искра в металл рядом с точкой удара. Следа на листе нет. */
  private spark(plane: Plane, u: number, v: number, heavy: boolean): void {
    const seat = solidSeat(plane.skin.mask, plane.skin.w, plane.skin.h, u, v);
    if (!seat) {
      return;
    }
    const at = worldOf(plane, seat.u, seat.v);
    this.debris.burst(at.x, at.y, 'spark', heavy, 'field');
  }

  private texel(
    plane: Plane,
    x: number,
    y: number,
  ): { u: number; v: number } | null {
    if (plane.w < 1 || plane.h < 1) {
      return null;
    }
    const left = plane.x - plane.w / 2;
    const top = plane.sole - plane.h;
    return {
      u: clamp01((x - left) / plane.w),
      v: clamp01((y - top) / plane.h),
    };
  }

  private boom(plane: Plane): void {
    const nose = plane.mark.face === 'right' ? 0.32 : -0.32;
    const mid = plane.mark.face === 'right' ? -0.08 : 0.08;
    const y = plane.sole - plane.h * 0.46;
    const scale = Math.max(0.7, plane.w / 150);
    jetDeathBlast(
      this.scene,
      { x: plane.x + plane.w * nose, y },
      { x: plane.x + plane.w * mid, y },
      scale,
    );
  }

  private light(plane: Plane): void {
    this.fire.light(plane.index, hearthSpots(plane));
  }
}

/** Нос, середина и хвост. Высота разная, очаги не стоят в одну линию. */
const hearths = [
  { along: 0.3, lift: 0.4 },
  { along: 0.52, lift: 0.58 },
  { along: 0.74, lift: 0.36 },
] as const;

function hearthSpots(plane: Plane): { x: number; y: number }[] {
  const left = plane.x - plane.w / 2;
  return hearths.map((seat) => ({
    x: left + plane.w * seat.along,
    y: plane.sole - plane.h * seat.lift,
  }));
}

function readShots(value: unknown): number {
  const n = readNum(value);
  if (n === null || n < 0) {
    return 0;
  }
  return Math.floor(n);
}

function readHits(value: unknown): JetHit[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: JetHit[] = [];
  for (const item of value) {
    const row = readRecord(item);
    if (!row) {
      continue;
    }
    const u = readNum(row.u);
    const v = readNum(row.v);
    if (u === null || v === null) {
      continue;
    }
    if (u < 0 || u > 1 || v < 0 || v > 1) {
      continue;
    }
    out.push({ u, v, hole: row.hole === true });
    if (out.length >= 240) {
      break;
    }
  }
  return out;
}

function body(plane: Plane): HitBox {
  return {
    left: plane.x - plane.w / 2,
    right: plane.x + plane.w / 2,
    top: plane.sole - plane.h,
    bottom: plane.sole,
  };
}

function solid(plane: Plane, x: number, y: number): boolean {
  const mask = plane.skin.mask;
  if (plane.w < 1 || plane.h < 1) {
    return false;
  }
  const left = plane.x - plane.w / 2;
  const top = plane.sole - plane.h;
  const tx = Math.floor(((x - left) / plane.w) * plane.skin.w);
  const ty = Math.floor(((y - top) / plane.h) * plane.skin.h);
  if (tx < 0 || ty < 0 || tx >= plane.skin.w || ty >= plane.skin.h) {
    return false;
  }
  return mask[ty * plane.skin.w + tx] === 1;
}

function metalInCircle(
  plane: Plane,
  x: number,
  y: number,
  radius: number,
): boolean {
  if (!circleHitsRect(x, y, radius, body(plane))) {
    return false;
  }
  const box = body(plane);
  const r2 = radius * radius;
  const x0 = Math.max(box.left, x - radius);
  const x1 = Math.min(box.right, x + radius);
  const y0 = Math.max(box.top, y - radius);
  const y1 = Math.min(box.bottom, y + radius);
  for (let py = Math.floor(y0); py <= y1; py += 2) {
    for (let px = Math.floor(x0); px <= x1; px += 2) {
      const dx = px - x;
      const dy = py - y;
      if (dx * dx + dy * dy > r2) {
        continue;
      }
      if (solid(plane, px, py)) {
        return true;
      }
    }
  }
  return false;
}

function worldOf(plane: Plane, u: number, v: number): { x: number; y: number } {
  return {
    x: plane.x - plane.w / 2 + u * plane.w,
    y: plane.sole - plane.h + v * plane.h,
  };
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/** Транспорт на листе с пустым полем: подошва садится на колёса. */
function sheetKey(
  scene: Phaser.Scene,
  kind: JetKind | undefined,
  key: string,
): string {
  if (kind !== 'transport') {
    return key;
  }
  return fitJetSheet(scene, key);
}

function planeSpec(kind: JetKind | undefined): { hp: number; score: number } {
  if (kind === 'transport') {
    return transport;
  }
  return jetSpec;
}
