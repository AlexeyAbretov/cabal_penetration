import Phaser from 'phaser';
import type { GroundAt } from '../../campaign/ground';
import {
  grenade,
  house as statueStats,
  statue,
  palette,
} from '../../constants';
import { readNum, readRecord, type HpPhase } from '../../keep';
import type { StatueMark } from '../../types/statue';
import { circleHitsRect, type HitBox } from '../../combat';
import { shotFace, type Cover, type ShotFace } from '../../cover';
import { belowHorizon, type FrameLayout } from '../../layout';
import { blit, ensureCanvas } from './blit';
import { buildingBox } from './buildings';
import { Debris, onFace } from './debris';
import { paintSeat } from './seat';
import { Pix } from './pix';
import {
  statueRemainsHeight,
  drawStatueRemains,
  paintStatueFrame,
} from './statueDraw';

type Phase = 'up' | 'collapse' | 'scrap' | 'down';

type Flight = {
  root: Phaser.GameObjects.Container;
  image: Phaser.GameObjects.Image;
  scrap: Phaser.GameObjects.Image;
  key: string;
  scrapKey: string;
  id: number;
  mark: StatueMark;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  flash: number;
  stage: number;
  phase: Phase;
  collapse: number;
  clock: number;
  dust: number;
  art: Pix | null;
  mask: Uint8Array | null;
};

type Puff = {
  x: number;
  y: number;
  ox: number;
  oy: number;
  r: number;
  life: number;
  max: number;
  spin: number;
  tone: number;
  left: number;
  right: number;
};

const dustTones = [
  palette.cream,
  palette.wallLite,
  palette.mortar,
  palette.pebble,
] as const;

/**
 * Арка на поле. Очередь колет, четыре гранаты роняют, как дом.
 * Стадии повреждения — трещины без дыр. Обрушение — низкий остов, без огня.
 * Бонус берётся из списка картинки. Пустая полоска статую не роняет.
 */
export class Statues {
  private readonly flights: Flight[];
  private puffs: Puff[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly seatGfx: Phaser.GameObjects.Graphics;
  private readonly dustGfx: Phaser.GameObjects.Graphics;
  private readonly debris: Debris;
  private readonly at: GroundAt;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;

  constructor(
    scene: Phaser.Scene,
    marks: readonly StatueMark[],
    field: Phaser.GameObjects.Container,
    at: GroundAt,
    debris: Debris,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.at = at;
    this.debris = debris;
    this.onBreak = onBreak;
    this.seatGfx = scene.add.graphics().setDepth(1.05);
    this.dustGfx = scene.add.graphics().setDepth(1.14);
    const maxHp = statueStats.blasts * grenade.propHits;
    this.flights = marks.map((mark, index) => {
      const key = ensureCanvas(scene, `statue-${index}`);
      const scrapKey = ensureCanvas(scene, `statue-scrap-${index}`);
      const image = scene.add
        .image(0, 0, key)
        .setOrigin(0.5, 1)
        .setVisible(false);
      const scrap = scene.add
        .image(0, 0, scrapKey)
        .setOrigin(0.5, 1)
        .setVisible(false);
      const root = scene.add.container(0, 0);
      root.add(scrap);
      root.add(image);
      field.add(root);
      return {
        root,
        image,
        scrap,
        key,
        scrapKey,
        id: index,
        mark,
        w: 0,
        h: 0,
        hp: maxHp,
        maxHp,
        flash: 0,
        stage: 0,
        phase: 'up',
        collapse: 0,
        clock: 0,
        dust: 0,
        art: null,
        mask: null,
      };
    });
  }

  note(): HpPhase[] {
    return this.flights.map((flight) => ({
      hp: flight.hp,
      phase:
        flight.phase === 'down'
          ? 'down'
          : flight.phase === 'up'
            ? 'up'
            : 'scrap',
    }));
  }

  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    data.forEach((item, index) => {
      const flight = this.flights[index];
      const row = readRecord(item);
      if (!flight || !row) {
        return;
      }
      const phase = row.phase;
      if (phase === 'down') {
        flight.phase = 'down';
        flight.hp = 0;
        return;
      }
      if (phase === 'scrap') {
        flight.phase = 'scrap';
        flight.hp = 0;
        flight.stage = statueStats.blasts - 1;
        return;
      }
      if (phase !== 'up') {
        return;
      }
      const hp = readNum(row.hp);
      if (hp === null) {
        return;
      }
      flight.phase = 'up';
      flight.hp = Math.min(flight.maxHp, Math.max(0, hp));
      flight.stage = woundStage(flight.hp, flight.maxHp);
    });
  }

  place(view: FrameLayout): void {
    this.view = view;
    const field = view.field;
    for (const flight of this.flights) {
      if (flight.phase === 'down') {
        continue;
      }
      const box = buildingBox(
        flight.mark.w,
        flight.mark.h,
        flight.mark.y,
        field,
      );
      const resized = box.w !== flight.w || box.h !== flight.h;
      flight.root.setPosition(
        field.x + flight.mark.x * field.width,
        field.y + belowHorizon(flight.mark.y, field),
      );
      if (resized) {
        flight.w = box.w;
        flight.h = box.h;
      }
      if (flight.phase === 'up' && (resized || !flight.image.visible)) {
        this.paintStanding(flight);
      }
      if (flight.phase === 'collapse' && resized) {
        this.paintStanding(flight);
      }
      if (
        (flight.phase === 'collapse' || flight.phase === 'scrap') &&
        resized
      ) {
        this.paintScrap(flight);
      }
      if (flight.phase === 'collapse' && flight.art) {
        this.sink(flight);
      }
      if (flight.phase === 'scrap') {
        flight.image.setVisible(false);
        flight.scrap.setVisible(flight.art !== null);
      }
      if (flight.phase === 'up') {
        flight.image.x = 0;
        flight.image.y = 0;
      }
    }
    this.paintSeats(view);
  }

  step(delta: number): void {
    for (const flight of this.flights) {
      flight.flash = Math.max(0, flight.flash - delta);
      if (flight.phase === 'up' || flight.phase === 'collapse') {
        if (flight.flash > 0) {
          flight.image.setTint(palette.ink);
        } else {
          flight.image.clearTint();
        }
      }
      if (flight.phase === 'collapse') {
        this.advance(flight, delta);
      }
    }
    this.tickDust(delta);
  }

  /** Статуя. Ближний силуэт закрывает её от пули. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const flight of this.flights) {
      if (flight.phase !== 'up' || flight.w < 1) {
        continue;
      }
      const face = facade(flight);
      const solid = flight.mask
        ? (x: number, y: number) => opaque(flight, x, y)
        : () => true;
      out.push(
        shotFace(flight.root, face, solid, (x, y) => {
          this.wound(flight, amount, x, y, false);
        }),
      );
    }
    return out;
  }

  shields(): Cover[] {
    const out: Cover[] = [];
    for (const flight of this.flights) {
      if (flight.phase !== 'up' || flight.w < 1 || !flight.mask) {
        continue;
      }
      const box = facade(flight);
      out.push({
        box,
        sole: box.bottom,
        opaque: (x, y) => opaque(flight, x, y),
      });
    }
    return out;
  }

  blast(x: number, y: number): void {
    for (const flight of this.flights) {
      if (
        flight.phase !== 'up' ||
        flight.w < 1 ||
        !circleHitsRect(x, y, grenade.blastRadius, facade(flight))
      ) {
        continue;
      }
      this.wound(flight, grenade.propHits, x, y, true);
    }
  }

  draw(): void {
    const gfx = this.dustGfx;
    gfx.clear();
    for (const puff of this.puffs) {
      const age = 1 - puff.life / puff.max;
      const alpha =
        age < 0.12
          ? (age / 0.12) * 0.94
          : age > 0.55
            ? ((1 - age) / 0.45) * 0.94
            : 0.94;
      if (alpha <= 0) {
        continue;
      }
      drawCloud(
        gfx,
        puff.x,
        puff.y,
        puff.r * (0.72 + age * 0.38),
        puff.tone,
        alpha,
      );
    }
  }

  private paintSeats(view: FrameLayout): void {
    this.seatGfx.clear();
    for (const flight of this.flights) {
      if (flight.phase === 'down' || flight.phase === 'collapse') {
        continue;
      }
      const image = flight.phase === 'scrap' ? flight.scrap : flight.image;
      if (!image.visible) {
        continue;
      }
      paintSeat(
        this.seatGfx,
        this.scene,
        {
          x: flight.root.x,
          y: flight.root.y,
          displayWidth: image.displayWidth,
          displayHeight: image.displayHeight,
          texture: image.texture,
        },
        view.field,
        view.track,
        3,
        { left: true, right: true, tuft: true },
        this.at,
      );
    }
  }

  private wound(
    flight: Flight,
    amount: number,
    x: number,
    y: number,
    heavy: boolean,
  ): void {
    if (flight.phase !== 'up' || amount <= 0) {
      return;
    }
    flight.hp -= amount;
    flight.flash = 80;
    const killing = flight.hp <= 0;
    this.spray(flight, x, y, heavy, killing);
    if (killing) {
      this.beginCollapse(flight);
      return;
    }
    const stage = woundStage(flight.hp, flight.maxHp);
    if (stage === flight.stage) {
      return;
    }
    flight.stage = stage;
    this.paintStanding(flight);
  }

  private spray(
    flight: Flight,
    x: number,
    y: number,
    heavy: boolean,
    collapse: boolean,
  ): void {
    const face = facade(flight);
    const spot = onFace(face, x, y);
    this.debris.burst(spot.x, spot.y, 'stone', heavy || collapse, 'field');
    if (!collapse) {
      return;
    }
    const mid = (face.left + face.right) / 2;
    for (const along of [0.2, 0.55, 0.85]) {
      const py = face.top + flight.h * along;
      if (Math.abs(py - spot.y) < 8) {
        continue;
      }
      this.debris.burst(mid, py, 'stone', false, 'field');
    }
  }

  private beginCollapse(flight: Flight): void {
    flight.phase = 'collapse';
    flight.stage = statueStats.blasts - 1;
    flight.collapse = 0;
    flight.clock = 0;
    flight.dust = 0;
    flight.image.x = 0;
    flight.image.y = 0;
    this.paintStanding(flight);
    this.paintScrap(flight);
    flight.scrap.setVisible(false);
    const field = this.view?.field;
    const x = flight.root.x;
    const y = flight.root.y - flight.h * 0.45;
    const rx = field ? (x - field.x) / Math.max(1, field.width) : flight.mark.x;
    const ry = field
      ? (y - field.y) / Math.max(1, field.height)
      : flight.mark.y;
    this.onBreak(statue.score, rx, ry);
    this.spawnDust(flight);
    this.refreshSeats();
  }

  private advance(flight: Flight, delta: number): void {
    flight.clock += delta;
    flight.collapse += delta / statue.collapseMs;
    flight.dust += delta;
    const t = Math.min(1, flight.collapse);
    const amp = Math.max(1, Math.round(flight.w * 0.016));
    const fade = 1 - easeIn(t);
    flight.image.x = Math.round(Math.sin(flight.clock * 0.046) * amp * fade);
    flight.image.y = Math.round(
      Math.sin(flight.clock * 0.037) * Math.max(1, amp * 0.5) * fade,
    );
    this.sink(flight);
    while (flight.dust >= 100) {
      flight.dust -= 100;
      this.spawnDust(flight);
    }
    if (flight.collapse < 1) {
      return;
    }
    flight.phase = 'scrap';
    flight.image.clearTint();
    flight.image.setVisible(false);
    flight.image.x = 0;
    flight.image.y = 0;
    this.paintScrap(flight);
    flight.scrap.setVisible(true);
    this.refreshSeats();
  }

  private sink(flight: Flight): void {
    if (!flight.art) {
      return;
    }
    const maxDrop = Math.round(flight.h * (1 - statue.remains));
    const drop = Math.round(easeIn(Math.min(1, flight.collapse)) * maxDrop);
    blit(this.scene, flight.key, sinkArt(flight.art, drop));
    flight.image.setTexture(flight.key);
    flight.image.setDisplaySize(flight.w, flight.h);
  }

  private paintStanding(flight: Flight): void {
    if (flight.w < 1 || flight.h < 1) {
      return;
    }
    const art = paintStatueFrame(
      flight.w,
      flight.h,
      flight.mark.variant,
      flight.stage,
    );
    if (!art) {
      flight.art = null;
      flight.mask = null;
      flight.image.setVisible(false);
      return;
    }
    flight.art = art;
    flight.mask = shade(art);
    blit(this.scene, flight.key, art);
    flight.image.setTexture(flight.key);
    flight.image.setDisplaySize(flight.w, flight.h);
    flight.image.setVisible(true);
  }

  private paintScrap(flight: Flight): void {
    if (!flight.art) {
      flight.scrap.setVisible(false);
      return;
    }
    const art = drawStatueRemains(flight.art);
    blit(this.scene, flight.scrapKey, art);
    flight.scrap.setTexture(flight.scrapKey);
    flight.scrap.setDisplaySize(flight.w, statueRemainsHeight(flight.h));
  }

  private spawnDust(flight: Flight): void {
    const band = plinthBand(flight);
    const count = Math.max(2, Math.round(flight.w / 52));
    const spanX = band.right - band.left;
    for (let i = 0; i < count; i += 1) {
      const r = Math.max(
        6,
        Math.round(flight.w * (0.07 + Math.random() * 0.04)),
      );
      const inset = Math.min(r * 0.4, spanX * 0.15);
      const ox =
        band.left + inset + Math.random() * Math.max(0, spanX - inset * 2);
      const oy = band.bottom - r * 0.22;
      const life = 440 + Math.random() * 160;
      this.puffs.push({
        x: ox,
        y: oy,
        ox,
        oy,
        r,
        life,
        max: life,
        spin: Math.random() * Math.PI * 2,
        tone: dustTones[Math.floor(Math.random() * dustTones.length)]!,
        left: band.left,
        right: band.right,
      });
    }
  }

  private tickDust(delta: number): void {
    const dt = delta / 1000;
    const next: Puff[] = [];
    for (const puff of this.puffs) {
      puff.life -= delta;
      if (puff.life <= 0) {
        continue;
      }
      puff.spin += dt * 5;
      puff.x = clamp(puff.ox + Math.sin(puff.spin) * 2, puff.left, puff.right);
      puff.y = puff.oy + Math.cos(puff.spin * 0.7) * 2;
      next.push(puff);
    }
    this.puffs = next;
  }

  private refreshSeats(): void {
    if (this.view) {
      this.paintSeats(this.view);
    }
  }
}

function opaque(flight: Flight, x: number, y: number): boolean {
  const mask = flight.mask;
  if (!mask) {
    return false;
  }
  const lx = Math.floor(x - (flight.root.x - flight.w / 2));
  const ly = Math.floor(y - (flight.root.y - flight.h));
  if (lx < 0 || ly < 0 || lx >= flight.w || ly >= flight.h) {
    return false;
  }
  return mask[ly * flight.w + lx] === 1;
}

function shade(pix: Pix): Uint8Array {
  const mask = new Uint8Array(pix.w * pix.h);
  const src = pix.data;
  for (let y = 0; y < pix.h; y += 1) {
    for (let x = 0; x < pix.w; x += 1) {
      let solid = false;
      for (let dy = -1; dy <= 1 && !solid; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= pix.h) {
          continue;
        }
        const row = yy * pix.w;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= pix.w) {
            continue;
          }
          if (src[(row + xx) * 4 + 3]! < 128) {
            continue;
          }
          solid = true;
          break;
        }
      }
      if (solid) {
        mask[y * pix.w + x] = 1;
      }
    }
  }
  return mask;
}

function facade(flight: Flight): HitBox {
  return {
    left: flight.root.x - flight.w / 2,
    right: flight.root.x + flight.w / 2,
    top: flight.root.y - flight.h,
    bottom: flight.root.y,
  };
}

function plinthBand(flight: Flight): {
  left: number;
  right: number;
  bottom: number;
} {
  return {
    left: flight.root.x - flight.w / 2,
    right: flight.root.x + flight.w / 2,
    bottom: flight.root.y,
  };
}

function woundStage(hp: number, maxHp: number): number {
  const lost = maxHp - Math.max(0, hp);
  return Math.min(statueStats.blasts - 1, Math.floor(lost / grenade.propHits));
}

function easeIn(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u;
}

function sinkArt(src: Pix, dy: number): Pix {
  const out = new Pix(src.w, src.h);
  const shift = Math.max(0, Math.min(src.h, dy));
  const row = src.w * 4;
  for (let y = 0; y < src.h - shift; y += 1) {
    const from = y * row;
    out.data.set(src.data.subarray(from, from + row), (y + shift) * row);
  }
  return out;
}

function clamp(v: number, min: number, max: number): number {
  if (max < min) {
    return (min + max) / 2;
  }
  return Math.min(max, Math.max(min, v));
}

function drawCloud(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  r: number,
  tone: number,
  alpha: number,
): void {
  const lobes: readonly [number, number, number, number][] = [
    [0, r * 0.28, 0.92, palette.creamDark],
    [-r * 0.5, r * 0.06, 0.64, tone],
    [r * 0.52, r * 0.02, 0.6, tone],
    [0, -r * 0.06, 0.86, tone],
    [0, -r * 0.48, 0.52, palette.wallLite],
    [-r * 0.16, -r * 0.52, 0.3, palette.creamLite],
  ];
  for (const [dx, dy, scale, color] of lobes) {
    fillDisc(gfx, cx + dx, cy + dy, r * scale, color, alpha);
  }
}

function fillDisc(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  r: number,
  color: number,
  alpha: number,
): void {
  if (r < 1.5) {
    return;
  }
  const rad = r;
  const r2 = rad * rad;
  const y0 = Math.floor(cy - rad);
  const y1 = Math.ceil(cy + rad);
  gfx.fillStyle(color, alpha);
  for (let y = y0; y <= y1; y += 1) {
    const dy = y + 0.5 - cy;
    const span = r2 - dy * dy;
    if (span <= 0) {
      continue;
    }
    const half = Math.sqrt(span);
    const x0 = Math.ceil(cx - half);
    const x1 = Math.floor(cx + half);
    if (x1 >= x0) {
      gfx.fillRect(x0, y, x1 - x0 + 1, 1);
    }
  }
}
