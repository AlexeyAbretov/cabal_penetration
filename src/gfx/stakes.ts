import Phaser from 'phaser';
import { circleHitsRect } from '../hit';
import { shotFace, type Cover, type ShotFace } from '../cover';
import { grenade, stake } from '../constants';
import { palette } from '../palette';
import { stakeBays, stakeFrame, stakeStep, type StakeMark } from '../types';
import type { FrameLayout } from '../layout';
import { blit, ensureCanvas } from './blit';
import {
  flyingChip as chip,
  paintFlyingChips,
  wideRim,
  type FlyingChip,
} from './chipPaint';
import { hash, Pix } from './pix';
import { shade } from './shade';

type Bay = {
  hp: number;
  alive: boolean;
  flash: number;
  start: number;
  end: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type Run = {
  mark: StakeMark;
  score: number;
  ready: boolean;
  cuts: number[];
  bays: Bay[];
  x0: number;
  feet: number;
  height: number;
  span: number;
  fieldX: number;
  fieldY: number;
  ox: number;
  oy: number;
  image: Phaser.GameObjects.Image;
  key: string;
  sig: string;
  /** Плотные пиксели веток и травы. Пустой верх море не закрывает. */
  mask: Uint8Array | null;
  maskW: number;
  maskH: number;
};

const woods = [palette.sand, palette.pebble, palette.sandDark, palette.wood];

/** Сколько пикселей трава спускается ниже подошвы, на землю. */
const grassHang = 6;

/**
 * Забор из веток на поле. Стену у ног не закрывает.
 * Секция — пролёт одной длины. Очередь колет, граната снимает сразу.
 * Сломанная не пропадает: трава на месте, ветки остаются третью.
 * Очки есть. Бонус не роняет.
 * Пустая клетка над ветками море и технику не закрывает.
 */
export class Stakes {
  private readonly runs: Run[];
  /** Секции, сломанные до первой раскладки. true — ещё стоит. */
  private broken: (readonly boolean[] | undefined)[] | null = null;
  private chips: FlyingChip[] = [];
  private view: FrameLayout | null = null;
  private readonly scene: Phaser.Scene;
  private readonly chipsGfx: Phaser.GameObjects.Graphics;
  private readonly onBreak: (score: number, rx: number, ry: number) => void;

  constructor(
    scene: Phaser.Scene,
    marks: readonly StakeMark[],
    field: Phaser.GameObjects.Container,
    onBreak: (score: number, rx: number, ry: number) => void,
  ) {
    this.scene = scene;
    this.onBreak = onBreak;
    this.chipsGfx = scene.add.graphics().setDepth(3.2);
    this.runs = marks.map((mark, index) => {
      const key = `stake-${index}`;
      const image = scene.add
        .image(0, 0, ensureCanvas(scene, key))
        .setOrigin(0, 0)
        .setDepth(0.25)
        .setVisible(false);
      field.add(image);
      return {
        mark,
        score: mark.score ?? stake.score,
        ready: false,
        cuts: [],
        bays: [],
        x0: 0,
        feet: 0,
        height: 0,
        span: 0,
        fieldX: 0,
        fieldY: 0,
        ox: 0,
        oy: 0,
        image,
        key,
        sig: '',
        mask: null,
        maskW: 0,
        maskH: 0,
      };
    });
  }

  note(): boolean[][] {
    return this.runs.map((run) => run.bays.map((bay) => bay.alive));
  }

  /**
   * Сломанные секции. Раскладка рисует траву и короткие ветки.
   */
  recall(data: unknown): void {
    if (!Array.isArray(data)) {
      return;
    }
    this.broken = data.map((row) =>
      Array.isArray(row) ? row.map((cell) => cell !== false) : [],
    );
    if (!this.view) {
      return;
    }
    this.runs.forEach((run, index) => {
      const flags = this.broken?.[index];
      if (!flags || !run.ready) {
        return;
      }
      run.bays.forEach((bay, i) => {
        if (flags[i] !== false) {
          return;
        }
        bay.alive = false;
        bay.hp = 0;
      });
      this.paint(run);
    });
  }

  bind(view: FrameLayout): void {
    this.view = view;
    this.place();
  }

  step(delta: number): void {
    for (const run of this.runs) {
      let hot = false;
      for (const bay of run.bays) {
        bay.flash = Math.max(0, bay.flash - delta);
        if (bay.flash > 0) {
          hot = true;
        }
      }
      if (hot) {
        run.image.setTint(palette.ink);
      } else {
        run.image.clearTint();
      }
    }
    this.tickChips(delta);
  }

  /** Секция забора. Ближний силуэт закрывает ветки от пули. */
  faces(amount: number): ShotFace[] {
    const out: ShotFace[] = [];
    for (const run of this.runs) {
      for (const bay of run.bays) {
        if (!bay.alive) {
          continue;
        }
        out.push(
          shotFace(
            run.image,
            bay,
            (x, y) => woodAt(run, x, y),
            (x, y) => {
              this.wound(run, bay, amount, x, y);
            },
          ),
        );
      }
    }
    return out;
  }

  /** Целая секция закрывает пехоту за ветками. */
  shields(): Cover[] {
    const out: Cover[] = [];
    for (const run of this.runs) {
      for (const bay of run.bays) {
        if (!bay.alive || bay.right <= bay.left) {
          continue;
        }
        const box = {
          left: bay.left,
          right: bay.right,
          top: bay.top,
          bottom: bay.bottom,
        };
        out.push({
          box,
          sole: box.bottom,
          opaque: (x, y) => woodAt(run, x, y),
        });
      }
    }
    return out;
  }

  /** Разрыв снимает каждую секцию, чьи ветки входят в круг. */
  blast(x: number, y: number): void {
    for (const run of this.runs) {
      for (const bay of run.bays) {
        if (!bay.alive || !blastHitsWood(run, bay, x, y)) {
          continue;
        }
        this.wound(run, bay, bay.hp, x, y);
      }
    }
  }

  draw(): void {
    const gfx = this.chipsGfx;
    gfx.clear();
    paintFlyingChips(this.chips, () => gfx, wideRim(palette.woodLite));
  }

  private place(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    const field = view.field;
    for (let index = 0; index < this.runs.length; index += 1) {
      const run = this.runs[index];
      if (run) {
        this.layout(run, field, index);
      }
    }
  }

  /**
   * Число секций фиксируется на первом кадре.
   * Дальше окно только растягивает те же пролёты.
   */
  private layout(run: Run, field: FrameLayout['field'], index: number): void {
    const frame = stakeFrame(run.mark, field);
    run.x0 = frame.x0;
    run.feet = frame.feet;
    run.height = frame.height;
    run.span = frame.span;
    run.fieldX = field.x;
    run.fieldY = field.y;
    if (!run.ready) {
      const boxes = stakeBays(frame.span, frame.height);
      const span = Math.max(1, frame.span);
      run.cuts = [...boxes.map((box) => box.start / span), 1];
      const flags = this.broken?.[index];
      run.bays = boxes.map((box, bayIndex) => {
        const alive = flags?.[bayIndex] !== false;
        return {
          hp: alive ? stake.hp : 0,
          alive,
          flash: 0,
          start: box.start,
          end: box.end,
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
        };
      });
      run.ready = true;
    } else {
      for (let i = 0; i < run.bays.length; i += 1) {
        const bay = run.bays[i]!;
        const start = Math.round((run.cuts[i] ?? 0) * run.span);
        const end = Math.round((run.cuts[i + 1] ?? 1) * run.span);
        bay.start = start;
        bay.end = Math.max(start + 1, end);
      }
    }
    const last = run.bays.length - 1;
    for (let i = 0; i < run.bays.length; i += 1) {
      const bay = run.bays[i]!;
      bay.left = run.x0 + bay.start;
      bay.right = run.x0 + bay.end + (i === last ? 2 : 0);
      bay.bottom = run.feet + grassHang;
    }
    this.paint(run);
  }

  private wound(
    run: Run,
    bay: Bay,
    amount: number,
    x: number,
    y: number,
  ): void {
    if (!bay.alive || amount <= 0) {
      return;
    }
    bay.hp -= amount;
    bay.flash = 80;
    if (bay.hp > 0) {
      this.spawn(x, y, 0.55, 3);
      return;
    }
    bay.alive = false;
    const sx = (bay.left + bay.right) / 2;
    const sy = (bay.top + bay.bottom) / 2;
    this.onBreak(run.score, sx, sy);
    this.spawn(sx, run.feet - run.height * 0.55, 1, 6);
    this.paint(run);
  }

  private tickChips(delta: number): void {
    const dt = delta / 1000;
    const next: FlyingChip[] = [];
    for (const bit of this.chips) {
      bit.life -= delta;
      if (bit.life <= 0) {
        continue;
      }
      bit.vy += 920 * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      next.push(bit);
    }
    this.chips = next;
  }

  private spawn(x: number, y: number, power: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      this.chips.push(
        chip(
          x,
          y,
          dir * (80 + Math.random() * 140) * power,
          -(60 + Math.random() * 160) * power,
          2 + Math.floor(Math.random() * 2),
          1 + Math.floor(Math.random() * 2),
          woods[Math.floor(Math.random() * woods.length)]!,
          400 + Math.random() * 220,
          true,
        ),
      );
    }
  }

  private paint(run: Run): void {
    if (run.span < 1 || run.bays.length === 0) {
      run.image.setVisible(false);
      run.sig = '';
      run.mask = null;
      return;
    }
    const bits = run.bays.map((bay) => (bay.alive ? '0' : '1')).join('');
    const sig = `${run.x0}.${run.feet}.${run.height}.${run.span}.${bits}`;
    if (sig !== run.sig) {
      run.sig = sig;
      const drawn = drawFence(run);
      run.ox = drawn.ox;
      run.oy = drawn.oy;
      run.mask = shade(drawn.pix);
      run.maskW = drawn.pix.w;
      run.maskH = drawn.pix.h;
      blit(this.scene, run.key, drawn.pix);
      run.image.setTexture(run.key);
      run.image.setDisplaySize(drawn.pix.w, drawn.pix.h);
    }
    fitTops(run);
    run.image.setPosition(run.ox, run.oy);
    run.image.setDepth(0.25 + run.feet / 10000);
    run.image.setVisible(true);
  }
}

/** Верх секции — самая высокая ветка, не пустой край кадра. */
function fitTops(run: Run): void {
  for (const bay of run.bays) {
    bay.top = woodTop(run, bay);
  }
}

function woodAt(run: Run, x: number, y: number): boolean {
  const mask = run.mask;
  if (!mask || run.maskW < 1 || run.maskH < 1) {
    return false;
  }
  const lx = Math.floor(x - run.ox);
  const ly = Math.floor(y - run.oy);
  if (lx < 0 || ly < 0 || lx >= run.maskW || ly >= run.maskH) {
    return false;
  }
  return mask[ly * run.maskW + lx] === 1;
}

function woodTop(run: Run, bay: Bay): number {
  const mask = run.mask;
  if (!mask) {
    return run.feet;
  }
  const x0 = Math.max(0, Math.floor(bay.left - run.ox));
  const x1 = Math.min(run.maskW, Math.ceil(bay.right - run.ox));
  for (let y = 0; y < run.maskH; y += 1) {
    const row = y * run.maskW;
    for (let x = x0; x < x1; x += 1) {
      if (mask[row + x] === 1) {
        return run.oy + y;
      }
    }
  }
  return run.feet;
}

function blastHitsWood(run: Run, bay: Bay, x: number, y: number): boolean {
  if (!circleHitsRect(x, y, grenade.blastRadius, bay)) {
    return false;
  }
  const mask = run.mask;
  if (!mask) {
    return false;
  }
  const r2 = grenade.blastRadius * grenade.blastRadius;
  const x0 = Math.max(0, Math.floor(bay.left - run.ox));
  const x1 = Math.min(run.maskW, Math.ceil(bay.right - run.ox));
  const y0 = Math.max(0, Math.floor(bay.top - run.oy));
  const y1 = Math.min(run.maskH, Math.ceil(bay.bottom - run.oy));
  for (let py = y0; py < y1; py += 1) {
    const wy = run.oy + py + 0.5;
    const row = py * run.maskW;
    for (let px = x0; px < x1; px += 1) {
      if (mask[row + px] !== 1) {
        continue;
      }
      const wx = run.ox + px + 0.5;
      const dx = wx - x;
      const dy = wy - y;
      if (dx * dx + dy * dy <= r2) {
        return true;
      }
    }
  }
  return false;
}

function drawFence(run: Run): { pix: Pix; ox: number; oy: number } {
  const pad = 4;
  const rise = 4;
  const step = stakeStep(run.height);
  const ox = run.x0 - pad;
  const oy = run.feet - run.height - rise;
  const pix = new Pix(run.span + pad * 2 + 4, run.height + rise + grassHang);
  const ground = run.feet - oy;
  const seed = Math.round(run.mark.x * 1000);
  for (let along = 0; along < run.span; along += step) {
    const bay = bayAt(run, along);
    if (!bay) {
      continue;
    }
    paintStake(pix, pad + along, ground, run.height, seed, along, bay.alive);
  }
  for (const bay of run.bays) {
    paintGrass(pix, pad + bay.start, pad + bay.end, ground, seed + bay.start);
  }
  return { pix, ox, oy };
}

function bayAt(run: Run, along: number): Bay | null {
  for (const bay of run.bays) {
    if (along >= bay.start && along < bay.end) {
      return bay;
    }
  }
  return run.bays[run.bays.length - 1] ?? null;
}

function paintStake(
  pix: Pix,
  x: number,
  ground: number,
  height: number,
  seed: number,
  along: number,
  alive: boolean,
): void {
  const n = hash(along, seed);
  let part = 0.4 + (n % 58) / 100;
  if (n % 8 === 0) {
    part = 0.26 + (hash(along, seed + 3) % 14) / 100;
  }
  const full = Math.max(4, Math.round(height * part));
  const tall = alive ? full : Math.max(3, Math.round(full / 3));
  const thick = n % 5 === 0 ? 3 : 2;
  const lean = n % 6 === 0 ? (n % 2 === 0 ? -1 : 1) : 0;
  const wood = woods[n % woods.length]!;
  const shade = n % 3 === 0 ? palette.bark : palette.woodDark;
  const left = x + lean;
  pix.fill(left, ground - tall, thick, tall, wood);
  pix.fill(left + thick - 1, ground - tall, 1, tall, shade);
  const tip = hash(along, seed + 9) % 3;
  if (tip > 0) {
    pix.fill(left, ground - tall - tip, 1, tip, wood);
  }
}

/**
 * Кучки былинок у подошвы. Корень на земле перед жердью,
 * верх чуть заходит на древесину.
 */
function paintGrass(
  pix: Pix,
  x0: number,
  x1: number,
  ground: number,
  seed: number,
): void {
  for (let x = x0; x < x1; x += 4) {
    const n = hash(x, seed);
    if (n % 5 === 0) {
      continue;
    }
    clump(pix, x + (n % 3) - 1, ground, seed + x);
  }
}

function clump(pix: Pix, x: number, ground: number, seed: number): void {
  const blades = 2 + (hash(seed, 1) % 2);
  for (let i = 0; i < blades; i += 1) {
    const n = hash(seed, i + 2);
    const lean = (n % 3) - 1;
    const up = 1 + (n % 3);
    const down = 2 + (hash(seed, i + 9) % 4);
    blade(pix, x + i - 1, ground, lean, up, down, n);
  }
}

function blade(
  pix: Pix,
  x: number,
  ground: number,
  lean: number,
  up: number,
  down: number,
  n: number,
): void {
  const tip = ground - up;
  const root = ground + down;
  const span = Math.max(1, root - tip);
  for (let y = tip; y <= root; y += 1) {
    const t = (y - tip) / span;
    const px = x + Math.round(lean * t);
    const color = y >= ground ? rootInk(n) : tipInk(n);
    pix.px(px, y, color);
  }
}

function tipInk(n: number): number {
  if (n % 4 === 0) {
    return palette.grassLite;
  }
  return palette.grass;
}

function rootInk(n: number): number {
  if (n % 2 === 0) {
    return palette.grassDark;
  }
  return palette.grass;
}
