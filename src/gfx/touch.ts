import Phaser from 'phaser';
import { touch } from '../constants';
import { palette } from '../palette';
import type { Rect } from '../layout';

export type TouchChrome = 'play' | 'pause' | 'down' | 'off';

export type TouchMove = {
  left: boolean;
  right: boolean;
  shift: boolean;
  shiftPressed: boolean;
  kneel: boolean;
  ctrlPressed: boolean;
  /** Стик в шаге или беге. Колено и мёртвая зона — солдат стоит. */
  locomoting: boolean;
  /**
   * Палец лежит на кресте. Очередь с него включает слой ввода, и только когда
   * тело стоит.
   */
  aimHeld: boolean;
  grenadePressed: boolean;
};

/** Кнопка гранаты на пальце. Круг 128×128, кромка по краю кадра. */
export const touchGrenade = {
  key: 'touch-grenade',
  url: 'assets/touch-grenade.png',
} as const;

type Circle = { x: number; y: number; r: number };

type Hold = 'stick' | 'aim' | 'grenade' | 'pause' | 'help' | 'settings';

/**
 * Палец. Слева стик: вбок шаг, у края бег, прямо вниз колено.
 * Второе нажатие в ту же сторону за короткое окно — один перекат.
 * Второе нажатие вверх за то же окно — одна граната.
 * Очередь при этом можно не отпускать.
 * Справа палец тащит крест и не переносит его на себя. Тот же палец стреляет,
 * пока солдат стоит.
 * Круг гранаты над стиком спрятан: разметка и попадание остаются в коде.
 * Кнопку паузы в углу видит и мышь: щелчок по ней не ведёт крест и не стреляет.
 * Слева от неё такая же кнопка помощи, ещё левее — настройки.
 */
export class TouchLayer {
  private readonly input: Phaser.Input.InputPlugin;
  private readonly root: Phaser.GameObjects.Container;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly grenadeIcon: Phaser.GameObjects.Image | null;
  private readonly coarse: MediaQueryList | null;
  private readonly owns = new Map<number, Hold>();
  private readonly aimLast = new Map<number, { x: number; y: number }>();

  private chrome: TouchChrome = 'off';
  private shown = false;
  private touchAt = -Infinity;
  private byMouse = false;
  private canvas: DOMRect | null = null;
  private stickOffset: { x: number; y: number } | null = { x: 0, y: 0 };
  private left = 0;
  private top = 0;
  private width = 0;
  private height = 0;
  private hudTop = 0;
  private aimRect: Rect | null = null;
  private aim: { x: number; y: number } | null = null;
  private stick: Circle = { x: 0, y: 0, r: 1 };
  private grenadeBtn: Circle = { x: 0, y: 0, r: 1 };
  private aimRest: Circle = { x: 0, y: 0, r: 1 };
  private pauseBtn: Circle = { x: 0, y: 0, r: 1 };
  private helpBtn: Circle = { x: 0, y: 0, r: 1 };
  private settingsBtn: Circle = { x: 0, y: 0, r: 1 };
  private nx = 0;
  private ny = 0;
  /**
   * Первое нажатие стика в сторону. Второе в ту же сторону за окно даёт
   * перекат.
   */
  private sideTap: { dir: -1 | 1; at: number } | null = null;
  /** Сторона переката, пока кадр ввода её не забрал. */
  private rollDir: -1 | 1 | 0 = 0;
  /** Первое нажатие стика вверх. Второе за окно бросает гранату. */
  private upTap: number | null = null;
  private shiftHeld = false;
  /**
   * Круг гранаты над стиком. Спрятан: бросок — двойное нажатие стика вверх.
   * Разметка, попадание и рисунок круга остаются.
   */
  private grenadeShown = false;
  private grenadeEdge = false;
  private pauseEdge = false;
  private helpEdge = false;
  private settingsEdge = false;
  /**
   * Левая кнопка мыши зажата на паузе, помощи или настройках. Пока так, крест
   * стоит и очередь молчит.
   */
  private mousePause = false;
  private mouseHelp = false;
  private mouseSettings = false;
  /** Крест сейчас ещё и спуск: палец на нём, стик тело не ведёт. */
  private aimFiring = false;
  /** Касание может закончиться раньше следующего кадра. */
  private aimPressed = false;

  constructor(scene: Phaser.Scene) {
    this.input = scene.input;
    this.gfx = scene.add.graphics();
    this.grenadeIcon = scene.textures.exists(touchGrenade.key)
      ? scene.add.image(0, 0, touchGrenade.key).setOrigin(0.5).setVisible(false)
      : null;
    if (this.grenadeIcon) {
      scene.textures
        .get(touchGrenade.key)
        .setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    const chrome: Phaser.GameObjects.GameObject[] = [this.gfx];
    if (this.grenadeIcon) {
      chrome.push(this.grenadeIcon);
    }
    this.root = scene.add.container(0, 0, chrome).setDepth(8);
    this.coarse = window.matchMedia?.('(pointer: coarse)') ?? null;
    this.shown = !!this.coarse?.matches;
    this.coarse?.addEventListener('change', this.onCoarse);
    scene.input.on('pointerdown', this.onDown);
    scene.input.on('pointermove', this.onMove);
    scene.input.on('pointerup', this.onUp);
    scene.input.on('pointerupoutside', this.onUp);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.paint, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.coarse?.removeEventListener('change', this.onCoarse);
      scene.input.off('pointerdown', this.onDown);
      scene.input.off('pointermove', this.onMove);
      scene.input.off('pointerup', this.onUp);
      scene.input.off('pointerupoutside', this.onUp);
      scene.events.off(Phaser.Scenes.Events.UPDATE, this.paint, this);
      this.root.destroy();
    });
  }

  /**
   * Мышь жива, пока палец не лежит на стекле и не только что поднялся.
   * Иначе браузерный щелчок вслед за касанием включает очередь и тащит крест
   * под палец.
   */
  mouseLive(): boolean {
    if (performance.now() - this.touchAt < 350) {
      return false;
    }
    for (const pointer of this.input.manager.pointers) {
      if (pointer?.wasTouch && pointer.isDown) {
        return false;
      }
    }
    return true;
  }

  aimPoint(): { x: number; y: number } | null {
    return this.aim;
  }

  placeAim(x: number, y: number): void {
    if (!this.mouseLive()) {
      return;
    }
    this.byMouse = true;
    this.aim = this.aimRect ? clampAim(x, y, this.aimRect) : { x, y };
  }

  mouseAiming(): boolean {
    return this.byMouse && this.mouseLive();
  }

  restoreAim(point: { x: number; y: number }): void {
    this.byMouse = false;
    this.aim = point;
  }

  setChrome(mode: TouchChrome): void {
    if (mode === this.chrome) {
      return;
    }
    const leftPlay = this.chrome === 'play' && mode !== 'play';
    this.chrome = mode;
    if (leftPlay) {
      this.releasePlay();
    }
    this.paint();
  }

  setFrame(
    width: number,
    height: number,
    aimRect: Rect,
    hudTop: number,
    left: number,
    top: number,
    canvas: DOMRect,
  ): void {
    if (
      this.canvas?.width !== canvas.width ||
      this.canvas.height !== canvas.height ||
      this.canvas.left !== canvas.left ||
      this.canvas.top !== canvas.top ||
      this.width !== width ||
      this.height !== height ||
      this.left !== left ||
      this.top !== top
    ) {
      this.aimLast.clear();
      if (this.held('stick')) {
        this.stickOffset = null;
      }
    }
    this.canvas = canvas;
    this.left = left;
    this.top = top;
    this.width = width;
    this.height = height;
    this.hudTop = hudTop;
    this.aimRect = aimRect;
    if (!this.aim) {
      this.aim = {
        x: aimRect.x + aimRect.width / 2,
        y: aimRect.y + aimRect.height / 2,
      };
    } else {
      this.aim = clampAim(this.aim.x, this.aim.y, aimRect);
    }
    this.layout();
    this.paint();
  }

  sample(): TouchMove {
    const grenadePressed = this.grenadeEdge;
    this.grenadeEdge = false;
    const body = this.body();
    const aimHeld =
      this.chrome === 'play' && (this.aimPressed || this.held('aim'));
    this.aimPressed = false;
    return { ...body, aimHeld, grenadePressed };
  }

  /**
   * Кольцо креста показывает, что этот палец сейчас стреляет. Клавиатура и
   * перекат решаются снаружи.
   */
  noteAimFire(on: boolean): void {
    this.aimFiring = on;
  }

  takePause(): boolean {
    const pressed = this.pauseEdge;
    this.pauseEdge = false;
    return pressed;
  }

  takeHelp(): boolean {
    const pressed = this.helpEdge;
    this.helpEdge = false;
    return pressed;
  }

  takeSettings(): boolean {
    const pressed = this.settingsEdge;
    this.settingsEdge = false;
    return pressed;
  }

  /** Телефон: в подсказке жесты. Компьютер: клавиши и мышь. */
  fingerHints(): boolean {
    return !!this.coarse?.matches;
  }

  /**
   * Щелчок мыши пришёлся в кнопку паузы, помощи или настроек, и она ещё
   * зажата.
   */
  blocksMouse(): boolean {
    return this.mousePause || this.mouseHelp || this.mouseSettings;
  }

  /** Точка на круге паузы. Слой ввода читает это раньше, чем поставит крест. */
  overPause(x: number, y: number): boolean {
    return this.hitPause(x, y);
  }

  /** Точка на круге помощи. Щелчок не ведёт крест и не стреляет. */
  overHelp(x: number, y: number): boolean {
    return this.hitHelp(x, y);
  }

  /** Точка на круге настроек. Щелчок не ведёт крест и не стреляет. */
  overSettings(x: number, y: number): boolean {
    return this.hitSettings(x, y);
  }

  private body(): Pick<
    TouchMove,
    | 'left'
    | 'right'
    | 'shift'
    | 'shiftPressed'
    | 'kneel'
    | 'ctrlPressed'
    | 'locomoting'
  > {
    let left = false;
    let right = false;
    let kneel = false;
    let shift = false;
    let ctrlPressed = false;
    let locomoting = false;
    const mag = Math.hypot(this.nx, this.ny);
    if (this.chrome === 'play' && mag >= touch.dead) {
      if (this.ny >= touch.kneelY && Math.abs(this.nx) <= touch.kneelX) {
        kneel = true;
      } else if (Math.abs(this.nx) >= touch.dead) {
        locomoting = true;
        if (this.nx > 0) {
          right = true;
        } else {
          left = true;
        }
        shift = mag >= touch.run;
      }
    }
    if (this.rollDir !== 0 && this.chrome === 'play') {
      left = this.rollDir < 0;
      right = this.rollDir > 0;
      kneel = false;
      locomoting = true;
      ctrlPressed = true;
      this.rollDir = 0;
    } else if (this.chrome !== 'play') {
      this.rollDir = 0;
    }
    const shiftPressed = shift && !this.shiftHeld;
    this.shiftHeld = shift;
    return { left, right, shift, shiftPressed, kneel, ctrlPressed, locomoting };
  }

  private layout(): void {
    const short = Math.min(this.width, this.height);
    const radius = Math.round(Math.max(52, Math.min(78, short * 0.18)));
    const gap = 8;
    this.stick = {
      x: this.left + gap + radius,
      y: Math.max(radius + gap, this.hudTop - gap - radius),
      r: radius,
    };
    const grenadeR = Math.round(radius * 0.32);
    this.grenadeBtn = {
      x: this.stick.x,
      y: this.stick.y - radius - grenadeR - Math.round(radius * 0.35),
      r: grenadeR,
    };
    const restR = Math.round(radius * 0.72);
    this.aimRest = {
      x: this.left + this.width - gap - restR,
      y: Math.max(restR + gap, this.hudTop - gap - restR),
      r: restR,
    };
    const pauseR = this.coarse?.matches ? 22 : 11;
    const pauseRight = 14 + pauseR;
    const pauseTop = this.top + 10 + pauseR;
    this.pauseBtn = {
      x: this.left + this.width - pauseRight,
      y: pauseTop,
      r: pauseR,
    };
    this.helpBtn = {
      x: this.pauseBtn.x - pauseR * 2 - 8,
      y: pauseTop,
      r: pauseR,
    };
    this.settingsBtn = {
      x: this.helpBtn.x - pauseR * 2 - 8,
      y: pauseTop,
      r: pauseR,
    };
  }

  private readonly onCoarse = (): void => {
    this.shown = !!this.coarse?.matches;
    if (this.width > 0) {
      this.layout();
    }
  };

  private noteTouch(): void {
    this.byMouse = false;
    this.touchAt = performance.now();
    this.shown = true;
  }

  private readonly onDown = (pointer: Phaser.Input.Pointer): void => {
    const { worldX: x, worldY: y } = pointer;
    if (!pointer.wasTouch) {
      if (this.hitPause(x, y)) {
        this.mousePause = true;
        if (pointer.button === 0) {
          this.pauseEdge = true;
        }
      } else if (this.hitHelp(x, y)) {
        this.mouseHelp = true;
        if (pointer.button === 0) {
          this.helpEdge = true;
        }
      } else if (this.hitSettings(x, y)) {
        this.mouseSettings = true;
        if (pointer.button === 0) {
          this.settingsEdge = true;
        }
      }
      return;
    }
    this.noteTouch();
    if (this.chrome === 'down') {
      return;
    }
    if (this.hitPause(x, y)) {
      this.pauseEdge = true;
      this.owns.set(pointer.id, 'pause');
      return;
    }
    if (this.hitHelp(x, y)) {
      this.helpEdge = true;
      this.owns.set(pointer.id, 'help');
      return;
    }
    if (this.hitSettings(x, y)) {
      this.settingsEdge = true;
      this.owns.set(pointer.id, 'settings');
      return;
    }
    if (this.chrome !== 'play') {
      return;
    }
    if (this.grenadeShown && this.hit(this.grenadeBtn, x, y, 1.2)) {
      this.grenadeEdge = true;
      this.owns.set(pointer.id, 'grenade');
      return;
    }
    if (this.hit(this.stick, x, y, 1.2) && !this.held('stick')) {
      this.owns.set(pointer.id, 'stick');
      this.stickOffset = { x: 0, y: 0 };
      this.placeStick(x, y);
      this.noteSideTap();
      this.noteUpTap();
      return;
    }
    if (x >= this.left + this.width * 0.45 && !this.held('aim')) {
      this.aimPressed = true;
      this.owns.set(pointer.id, 'aim');
      this.aimLast.set(pointer.id, { x, y });
    }
  };

  private readonly onMove = (pointer: Phaser.Input.Pointer): void => {
    if (!pointer.wasTouch) {
      return;
    }
    this.noteTouch();
    const kind = this.owns.get(pointer.id);
    const { worldX: x, worldY: y } = pointer;
    if (kind === 'stick') {
      // После поворота сохраняем отклонение до движения от новой точки.
      if (!this.stickOffset) {
        this.stickOffset = {
          x: this.stick.x + this.nx * this.stick.r - x,
          y: this.stick.y + this.ny * this.stick.r - y,
        };
        return;
      }
      this.placeStick(x + this.stickOffset.x, y + this.stickOffset.y);
    }
    if (kind !== 'aim' || this.chrome !== 'play') {
      return;
    }
    const last = this.aimLast.get(pointer.id);
    this.aimLast.set(pointer.id, { x, y });
    if (!last) {
      return;
    }
    const dx = x - last.x;
    const dy = y - last.y;
    if (!this.aim || !this.aimRect) {
      return;
    }
    this.aim = clampAim(
      this.aim.x + dx * touch.aimGain,
      this.aim.y + dy * touch.aimGain,
      this.aimRect,
    );
  };

  private readonly onUp = (pointer: Phaser.Input.Pointer): void => {
    if (!pointer.wasTouch) {
      this.mousePause = false;
      this.mouseHelp = false;
      this.mouseSettings = false;
      return;
    }
    this.noteTouch();
    const kind = this.owns.get(pointer.id);
    this.owns.delete(pointer.id);
    this.aimLast.delete(pointer.id);
    if (kind === 'stick') {
      this.nx = 0;
      this.ny = 0;
    }
  };

  private placeStick(x: number, y: number): void {
    const dx = x - this.stick.x;
    const dy = y - this.stick.y;
    const reach = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(reach, this.stick.r);
    this.nx = (dx / reach) * (clamped / this.stick.r);
    this.ny = (dy / reach) * (clamped / this.stick.r);
  }

  /**
   * Нажатие влево или вправо. Повтор в ту же сторону за окно ставит перекат в
   * очередь кадра.
   */
  private noteSideTap(): void {
    const dir = this.sideDir();
    if (!dir) {
      this.sideTap = null;
      return;
    }
    const now = performance.now();
    const prev = this.sideTap;
    if (prev && prev.dir === dir && now - prev.at <= touch.doubleMs) {
      this.rollDir = dir;
      this.sideTap = null;
      return;
    }
    this.sideTap = { dir, at: now };
  }

  /**
   * Нажатие вверх. Повтор вверх за то же окно, что у переката, ставит один
   * бросок. Вбок и вниз это окно сбрасывают.
   */
  private noteUpTap(): void {
    if (!this.upDir()) {
      this.upTap = null;
      return;
    }
    const now = performance.now();
    const prev = this.upTap;
    if (prev !== null && now - prev <= touch.doubleMs) {
      this.grenadeEdge = true;
      this.upTap = null;
      return;
    }
    this.upTap = now;
  }

  /** Вверх сильнее, чем вбок, и дальше мёртвой зоны. Диагональ — шаг. */
  private upDir(): boolean {
    return this.ny < -touch.dead && Math.abs(this.ny) > Math.abs(this.nx);
  }

  private sideDir(): -1 | 1 | 0 {
    if (
      Math.abs(this.nx) < touch.dead ||
      Math.abs(this.nx) < Math.abs(this.ny)
    ) {
      return 0;
    }
    return this.nx > 0 ? 1 : -1;
  }

  private releasePlay(): void {
    for (const [id, kind] of this.owns) {
      if (kind === 'pause' || kind === 'help' || kind === 'settings') {
        continue;
      }
      this.owns.delete(id);
      this.aimLast.delete(id);
    }
    this.nx = 0;
    this.ny = 0;
    this.sideTap = null;
    this.upTap = null;
    this.rollDir = 0;
    this.shiftHeld = false;
    this.aimFiring = false;
    this.aimPressed = false;
  }

  private held(kind: Hold): boolean {
    for (const value of this.owns.values()) {
      if (value === kind) {
        return true;
      }
    }
    return false;
  }

  /** Бой и пауза. На смерти и на первом выборе сложности кнопки нет. */
  private hitPause(x: number, y: number): boolean {
    return this.cornerLive() && this.hit(this.pauseBtn, x, y, 1.15);
  }

  private hitHelp(x: number, y: number): boolean {
    return this.cornerLive() && this.hit(this.helpBtn, x, y, 1.15);
  }

  private hitSettings(x: number, y: number): boolean {
    return this.cornerLive() && this.hit(this.settingsBtn, x, y, 1.15);
  }

  private cornerLive(): boolean {
    return (
      this.width > 0 && (this.chrome === 'play' || this.chrome === 'pause')
    );
  }

  private hit(circle: Circle, x: number, y: number, slop: number): boolean {
    const reach = circle.r * slop;
    const dx = x - circle.x;
    const dy = y - circle.y;
    return dx * dx + dy * dy <= reach * reach;
  }

  private paint(): void {
    this.gfx.clear();
    this.grenadeIcon?.setVisible(false);
    if (this.chrome === 'off' || this.chrome === 'down' || this.width <= 0) {
      return;
    }
    this.paintPause();
    this.paintHelp();
    this.paintSettings();
    if (!this.shown || this.chrome !== 'play') {
      return;
    }
    this.paintStick();
    if (this.grenadeShown) {
      this.paintGrenade();
    }
    this.paintAimRest();
  }

  private paintStick(): void {
    const { x, y, r } = this.stick;
    this.ring(x, y, r, 0.22);
    this.tick(x, y, r, -1, 0);
    this.tick(x, y, r, 1, 0);
    this.tick(x, y, r, 0, -1);
    this.tick(x, y, r, 0, 1);
    this.gfx.fillStyle(palette.ink, 0.55);
    this.gfx.fillCircle(x + this.nx * r, y + this.ny * r, Math.round(r * 0.42));
  }

  private paintGrenade(): void {
    const { x, y, r } = this.grenadeBtn;
    const icon = this.grenadeIcon;
    if (icon) {
      icon
        .setPosition(x, y)
        .setDisplaySize(r * 2, r * 2)
        .setAlpha(0.7)
        .setVisible(true);
      return;
    }
    this.ring(x, y, r, 0.3);
    this.gfx.fillStyle(palette.grenade, 1);
    this.gfx.fillCircle(x, y + 2, Math.round(r * 0.28));
    this.gfx.fillStyle(palette.ink, 1);
    this.gfx.fillRect(x - 1, y - Math.round(r * 0.34), 2, Math.round(r * 0.22));
  }

  /**
   * Метка большого пальца. Кольцо не пружина: крест остаётся там, где палец его
   * оставил.
   */
  private paintAimRest(): void {
    const { x, y, r } = this.aimRest;
    const held = this.held('aim');
    this.gfx.lineStyle(2, palette.ink, held ? 0.7 : 0.35);
    this.gfx.strokeCircle(x, y, r);
    if (this.aimFiring) {
      this.gfx.lineStyle(3, 0xf2e27a, 0.9);
      this.gfx.strokeCircle(x, y, r);
    }
    const arm = Math.round(r * 0.28);
    this.gfx.lineStyle(2, 0xf2e27a, 0.8);
    this.gfx.lineBetween(x - arm, y, x + arm, y);
    this.gfx.lineBetween(x, y - arm, x, y + arm);
  }

  private paintPause(): void {
    const { x, y, r } = this.pauseBtn;
    const scale = r / 22;
    this.ring(x, y, r, 0.4, r < 22 ? 1 : 2);
    this.gfx.fillStyle(palette.ink, 0.9);
    const w = Math.max(1, Math.round(3 * scale));
    const h = Math.round(r * 0.7);
    this.gfx.fillRect(x - Math.round(5 * scale), y - h / 2, w, h);
    this.gfx.fillRect(x + Math.round(2 * scale), y - h / 2, w, h);
  }

  /** Шестерёнка из клеток: кнопка настроек. */
  private paintSettings(): void {
    const { x, y, r } = this.settingsBtn;
    this.ring(x, y, r, 0.4, r < 22 ? 1 : 2);
    const cell = r < 22 ? 1 : 2;
    const glyph = [
      '.....###.....',
      '.##..###..##.',
      '.###.###.###.',
      '..#########..',
      '...##...##...',
      '####.....####',
      '####.....####',
      '####.....####',
      '...##...##...',
      '..#########..',
      '.###.###.###.',
      '.##..###..##.',
      '.....###.....',
    ];
    const left = Math.round(x - (13 * cell) / 2);
    const top = Math.round(y - (glyph.length * cell) / 2);
    this.gfx.fillStyle(palette.ink, 0.95);
    for (let row = 0; row < glyph.length; row += 1) {
      const line = glyph[row] ?? '';
      for (let col = 0; col < line.length; col += 1) {
        if (line[col] !== '#') {
          continue;
        }
        this.gfx.fillRect(left + col * cell, top + row * cell, cell, cell);
      }
    }
  }

  /** Знак вопроса из клеток, чтобы на мелкой кнопке он не расплылся. */
  private paintHelp(): void {
    const { x, y, r } = this.helpBtn;
    this.ring(x, y, r, 0.4, r < 22 ? 1 : 2);
    const cell = r < 22 ? 1 : 2;
    const glyph = [
      ' ### ',
      '#   #',
      '    #',
      '   # ',
      '  #  ',
      '     ',
      '  #  ',
    ];
    const left = Math.round(x - (5 * cell) / 2);
    const top = Math.round(y - (glyph.length * cell) / 2);
    this.gfx.fillStyle(palette.ink, 0.95);
    for (let row = 0; row < glyph.length; row += 1) {
      const line = glyph[row] ?? '';
      for (let col = 0; col < line.length; col += 1) {
        if (line[col] !== '#') {
          continue;
        }
        this.gfx.fillRect(left + col * cell, top + row * cell, cell, cell);
      }
    }
  }

  private ring(
    x: number,
    y: number,
    r: number,
    alpha: number,
    stroke = 2,
  ): void {
    this.gfx.fillStyle(palette.black, alpha);
    this.gfx.fillCircle(x, y, r);
    this.gfx.lineStyle(stroke, palette.ink, 0.75);
    this.gfx.strokeCircle(x, y, r);
  }

  private tick(x: number, y: number, r: number, dx: number, dy: number): void {
    this.gfx.lineStyle(2, palette.ink, 0.45);
    this.gfx.lineBetween(
      x + dx * r * 0.72,
      y + dy * r * 0.72,
      x + dx * r * 0.92,
      y + dy * r * 0.92,
    );
  }
}

function clampAim(x: number, y: number, rect: Rect): { x: number; y: number } {
  const maxX = rect.x + Math.max(0, rect.width - 1);
  const maxY = rect.y + Math.max(0, rect.height - 1);
  return {
    x: Math.min(maxX, Math.max(rect.x, x)),
    y: Math.min(maxY, Math.max(rect.y, y)),
  };
}
