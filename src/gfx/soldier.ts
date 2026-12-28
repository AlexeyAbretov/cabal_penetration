import Phaser from 'phaser';
import {
  aimFan,
  deathFall,
  frame,
  kneelScale,
  motion,
  rollMove,
  soldierBox,
} from '../constants';
import { groundScale, playerScale } from '../world/village';
import type { DepartLinger } from '../ground';
import { palette } from '../palette';
import {
  fieldScale,
  movementScale,
  soldierFeetY,
  trackScale,
  wallTopY,
  type FrameLayout,
} from '../layout';
import {
  aimSideFrame,
  soldierAnimKey,
  soldierClips,
  soldierSheet,
  type SoldierClipName,
} from '../soldierSheet';
import {
  deathAngle,
  deathTorso,
  soldierDead,
  soldierDeath,
} from '../soldierDeath';
import type { MoveInput } from './input';
import { clearWade, paintWade, wadeCrop } from './wade';
import { WaterWake } from './waterWake';

type Roll = {
  dir: -1 | 1;
  duration: number;
  elapsed: number;
  distance: number;
  originX: number;
};

type Pose = 'stand' | 'kneel' | 'roll';

/**
 * Ноги на дорожке: шаг, бег, колено, короткий перекат.
 * Очередь сюда не входит. Пока зажат огонь, шаг из этого класса не вызывают.
 * Ступни на дорожке под забором, сразу над рамкой. Макушка забора чуть выше
 * шлема.
 */
export class Soldier {
  private readonly scene: Phaser.Scene;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly blood: Phaser.GameObjects.Graphics;
  private sprite: Phaser.GameObjects.Sprite | null = null;
  private deathSprite: Phaser.GameObjects.Sprite | null = null;
  /**
   * Падение и труп. Угол — противоположная сторона взгляда. Север падает на
   * запад.
   */
  private fallState: {
    elapsed: number;
    angle: number;
    corpse: boolean;
  } | null = null;
  /** Центр стойки в единицах дорожки. Во время победы остаётся на старте. */
  private trackX: number = frame.width / 2;
  private trackWidth: number = frame.width;
  private scaleX = 1;
  private offsetX = 0;
  private speedScale = 1;
  private cx = 0;
  private cy = 0;
  private feetY = 0;
  private bodyW: number = soldierBox.width;
  private bodyH: number = soldierBox.height;
  private angle = 0;
  private fill: number = palette.soldier;
  private alpha = 1;
  /** Непрозрачные пиксели текущего кадра. Ствол по ним не рисуется. */
  private inkName = '';
  private ink: Uint8Array | null = null;
  /**
   * Бег держится, пока Shift в связке с направлением. Огонь и перекат связку
   * рвут.
   */
  private runLatched = false;
  private kneeling = false;
  private firing = false;
  /**
   * 0–2 низко влево/прямо/вправо, 3–5 то же выше. Пока очередь не идёт, не
   * читается.
   */
  private aimColumn = 4;
  /**
   * Куда смотрел крест в последний выстрел. Язык отсчитывается от этой точки.
   */
  private aimX = 0;
  private aimY = 0;
  private gait: 'stand' | 'walk' | 'run' = 'stand';
  /** 1 — ряд листа как нарисован, вправо. -1 — зеркало того же ряда. */
  private face: -1 | 1 = 1;
  private clip = '';
  private pose: Pose = 'stand';
  private roll: Roll | null = null;
  /**
   * Победа. Доля времени обычной пробежки. Дальний участок может увести
   * её за 1: кадр ждёт ступни, не конец записи.
   * Стойка спиной: отдельного бега вглубь на листе нет.
   */
  private departing = false;
  private departT = 0;
  /** Дальний участок этой картинки. Нет — путь равномерный. */
  private lingerAt: (() => DepartLinger | null) | null = null;
  private departScale = 1;
  private departBob = 0;
  /** Середина дороги на строке ступней. Задаёт сцена. */
  private roadX: ((y: number) => number) | null = null;
  /** Открытая вода кадра. Нет пробы — солдат не заходит в воду. */
  private waterAt: ((x: number, y: number) => boolean) | null = null;
  /** Поясница уже под кромкой. Пока ступни мокрые, остаётся в воде. */
  private wading = false;
  private readonly wake = new WaterWake();
  /** Кадр пробежки уже прошёл: можно поставить новую метку следа. */
  private wakeDue = false;
  private view: FrameLayout | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.gfx = scene.add.graphics().setDepth(4.5);
    this.blood = scene.add.graphics().setDepth(4.4);
    if (
      scene.textures.exists(soldierDeath.key) &&
      scene.textures.exists(soldierDead.key)
    ) {
      this.deathSprite = scene.add
        .sprite(0, 0, soldierDeath.key, 0)
        .setOrigin(soldierDeath.footX, soldierDeath.footY)
        .setScale(soldierDeath.scale)
        .setDepth(4.5)
        .setVisible(false);
    }
  }

  /** Падение или труп на земле. Ввод и попадания в это время не берутся. */
  get dying(): boolean {
    return this.fallState !== null;
  }

  /**
   * Труп уже полежал. Сцена либо поднимает его, либо оставляет под надписью.
   */
  get deathSettled(): boolean {
    const fall = this.fallState;
    if (!fall) {
      return false;
    }
    return (
      fall.elapsed >= deathFall.frameMs * soldierDeath.frames + deathFall.lieMs
    );
  }

  /**
   * Куда смотрел в момент удара.
   * Огонь — сторона креста. Ход и перекат — вдоль дорожки. Стойка и колено —
   * север, в поле.
   */
  lookDir(): -1 | 0 | 1 {
    if (this.firing) {
      return this.aimSide();
    }
    if (this.roll || this.gait !== 'stand') {
      return this.face;
    }
    return 0;
  }

  /**
   * Падение назад, лицом вверх. look — куда смотрел: -1 запад, 0 север, 1
   * восток.
   * Ролик и труп поворачиваются в противоположную сторону. Север — на запад.
   * false — клеток нет, сцена оставляет мигание.
   */
  fall(look: -1 | 0 | 1): boolean {
    if (!this.deathSprite || this.fallState) {
      return false;
    }
    this.fallState = { elapsed: 0, angle: deathAngle(look), corpse: false };
    this.firing = false;
    this.kneeling = false;
    this.roll = null;
    this.gait = 'stand';
    this.runLatched = false;
    this.clip = '';
    return true;
  }

  advanceDeath(delta: number): void {
    const fall = this.fallState;
    if (!fall) {
      return;
    }
    fall.elapsed += delta;
    if (fall.elapsed >= deathFall.frameMs * soldierDeath.frames) {
      fall.corpse = true;
    }
  }

  /** Жизни ещё есть: снова стойка. Мигание включает сцена. */
  rise(): void {
    this.fallState = null;
    this.blood.clear();
    this.deathSprite?.setVisible(false);
    this.sprite?.setVisible(true).setAngle(0);
    this.clip = '';
  }

  /** Лист уже проверен по размеру. Анимации регистрирует сцена. */
  useSheet(): void {
    if (this.sprite) {
      return;
    }
    this.sprite = this.scene.add
      .sprite(this.cx, this.feetY, soldierSheet.key, 0)
      .setOrigin(0.5, 1)
      .setDepth(4.5);
    this.gfx.clear();
    this.gfx.setVisible(false);
    this.clip = '';
  }

  get x(): number {
    return this.trackX;
  }

  get rolling(): boolean {
    return this.roll !== null;
  }

  bind(view: FrameLayout): void {
    this.view = view;
    const track = view.track;
    if (track.worldWidth !== undefined) {
      this.trackWidth = track.worldWidth;
      this.scaleX = trackScale(track);
      this.offsetX = track.x;
      this.speedScale = 1;
      return;
    }
    // В остальных сценах сохраняем отступ в полхитбокса в пикселях
    // и прежнюю скорость относительно полной ширины окна.
    this.scaleX = Math.max(1, track.width - soldierBox.width) / this.pathLength;
    this.offsetX = track.x + ((1 - this.scaleX) * soldierBox.width) / 2;
    this.speedScale = movementScale(view) / this.scaleX;
  }

  private get pathLength(): number {
    return this.trackWidth - soldierBox.width;
  }

  private get projectedX(): number {
    const x = this.offsetX + this.trackX * this.scaleX;
    return this.view?.track.projectX?.(x) ?? x;
  }

  note(): { ratio: number; kneel: boolean; angle: number } {
    return {
      ratio: (this.trackX - soldierBox.width / 2) / this.pathLength,
      kneel: this.kneeling && !this.fallState,
      angle: this.fallState?.angle ?? 0,
    };
  }

  /** Доля пути используется только на границе снимка вкладки. */
  standShare(ratio: number, kneel: boolean): void {
    this.moveTo(soldierBox.width / 2 + ratio * this.pathLength);
    this.kneeling = kneel;
  }

  /**
   * Труп уже лежит. Экран смерти после обновления страницы не крутит падение
   * заново.
   */
  lie(angle: number): void {
    if (!this.deathSprite || this.fallState) {
      return;
    }
    const elapsed = deathFall.frameMs * soldierDeath.frames + deathFall.lieMs;
    this.fallState = { elapsed, angle, corpse: true };
    this.firing = false;
    this.kneeling = false;
    this.roll = null;
    this.gait = 'stand';
    this.runLatched = false;
    this.clip = '';
  }

  /** В старых сценах центр стартового листа задан в пикселях кадра. */
  standAt(x: number): void {
    const fixed = this.view?.track.worldWidth !== undefined;
    this.moveTo(fixed ? x : (x - this.offsetX) / this.scaleX);
  }

  private moveTo(x: number): void {
    const half = soldierBox.width / 2;
    this.trackX = Math.min(this.trackWidth - half, Math.max(half, x));
  }

  /**
   * true — кувырок начался в этом кадре. Очередь после этого обрывает сцена.
   */
  tryRoll(input: MoveInput): boolean {
    if (this.roll) {
      return false;
    }
    if (input.left === input.right) {
      return false;
    }
    const dir: -1 | 1 = input.right ? 1 : -1;
    if (input.ctrlPressed || (input.dirPressed && input.ctrl)) {
      return this.startRoll(dir);
    }
    return false;
  }

  advanceRoll(delta: number): void {
    const roll = this.roll;
    if (!roll) {
      return;
    }
    roll.elapsed += delta;
    const t = Math.min(1, roll.elapsed / roll.duration);
    const eased = 1 - (1 - t) * (1 - t);
    this.moveTo(roll.originX + roll.dir * roll.distance * eased);
    if (t >= 1) {
      this.roll = null;
    }
    this.place();
  }

  /**
   * Победа. Бег по середине дороги к горизонту, спиной в поле.
   * На открытой воде видна верхняя половина, по кромке остаётся след.
   * true — ступни на горизонте, картинку можно сменить.
   */
  depart(
    delta: number,
    roadX: (y: number) => number,
    waterAt?: (x: number, y: number) => boolean,
    lingerAt?: () => DepartLinger | null,
  ): boolean {
    const view = this.view;
    if (!view) {
      return false;
    }
    if (!this.departing) {
      this.departing = true;
      this.departT = 0;
      this.roll = null;
      this.kneeling = false;
      this.firing = false;
      this.gait = 'stand';
      this.clip = '';
    }
    this.roadX = roadX;
    this.waterAt = waterAt ?? null;
    this.lingerAt = lingerAt ?? null;
    this.departT += delta / motion.departMs;
    this.poseDepart();
    this.wake.step(delta);
    this.wakeDue = true;
    return this.feetY <= view.field.y;
  }

  /**
   * Ступни едут к верхнему краю поля. По дороге фигура сходится к её
   * середине и мельчает шкалой поля: низ полный рост, горизонт — дальний
   * масштаб. Короткий подскок держит шаг без нового ролика.
   */
  private poseDepart(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    this.applyPose();
    const t = this.departT;
    const startY = soldierFeetY(view.track);
    const horizon = view.field.y;
    // В Г+ горизонт дробный. Вычитание всего пути из startY может
    // оставить ступни на долю клетки ниже него и не завершить победу.
    this.feetY =
      view.field.projected && t >= 1
        ? horizon
        : Math.max(horizon, this.departFeet(startY, horizon));
    const fromX = this.projectedX;
    const mid = view.field.x + view.field.width / 2;
    const center = this.roadX?.(this.feetY) ?? mid;
    const u = Math.min(1, t / 0.3);
    const pull = u * u * (3 - 2 * u);
    const x = fromX + (center - fromX) * pull;
    this.departScale = view.field.projected
      ? groundScale(this.feetY, view.field)
      : fieldScale(this.feetY, view.field);
    const wave = Math.abs(Math.sin(t * Math.PI * 14));
    this.departBob = Math.round(wave * 3 * this.departScale);
    this.cx = view.track.projected ? x : Math.round(x);
    const h = this.bodyH * this.departScale;
    this.cy = Math.round(this.feetY - h / 2);
    this.senseWater(x);
  }

  /**
   * До дальнего участка — прежняя скорость, весь путь за время записи.
   * На участке боковой сдвиг занимает столько же, сколько бег на его ширину.
   * После него снова прежняя скорость до горизонта.
   */
  private departFeet(start: number, horizon: number): number {
    const span = Math.max(1, start - horizon);
    const speed = span / motion.departMs;
    const elapsed = this.departT * motion.departMs;
    const linger = this.lingerAt?.() ?? null;
    const from = linger
      ? Math.min(start, Math.max(horizon, linger.from))
      : horizon;
    const to = linger ? Math.min(from, Math.max(horizon, linger.to)) : horizon;
    const approach = start - from;
    const slide = from - to;
    const approachMs = approach / speed;
    if (slide <= 0 || elapsed <= approachMs) {
      return start - Math.min(span, speed * elapsed);
    }
    const road = this.roadX;
    const side = road ? Math.abs(road(to) - road(from)) : 0;
    const slideMs = Math.max(slide, side) / speed;
    if (elapsed <= approachMs + slideMs) {
      const slideSpeed = slide / slideMs;
      return from - slideSpeed * (elapsed - approachMs);
    }
    const rest = speed * (elapsed - approachMs - slideMs);
    return to - rest;
  }

  step(
    delta: number,
    input: MoveInput,
    showFire: boolean,
    aimX: number,
    aimY: number,
  ): void {
    const view = this.view;
    if (!view) {
      return;
    }

    if (input.firing) {
      this.runLatched = false;
      this.firing = showFire;
      this.gait = 'stand';
      this.kneeling = input.kneel;
      this.place();
      if (showFire) {
        this.look(aimX, aimY);
      }
      return;
    }

    this.firing = false;
    const oneWay = input.left !== input.right;
    if (!input.shift) {
      this.runLatched = false;
    } else if (oneWay && (input.dirPressed || input.shiftPressed)) {
      this.runLatched = true;
    }

    if (input.kneel && !oneWay) {
      this.kneeling = true;
      this.gait = 'stand';
      this.place();
      return;
    }

    this.kneeling = false;
    if (!oneWay) {
      this.gait = 'stand';
      this.place();
      return;
    }
    this.gait = this.runLatched ? 'run' : 'walk';
    this.faceInput(input);

    const speed =
      (this.runLatched ? motion.run : motion.walk) * this.speedScale;
    const distance = (input.right ? 1 : -1) * speed * (delta / 1000);
    this.moveTo(this.trackX + distance);
    this.place();
  }

  place(): void {
    const view = this.view;
    if (!view) {
      return;
    }
    if (this.departing) {
      this.poseDepart();
      return;
    }
    this.applyPose();
    this.feetY = soldierFeetY(view.track);
    this.cx = view.track.projected
      ? this.projectedX
      : Math.round(this.projectedX);
    this.cy = Math.round(this.feetY - this.bodyH / 2);
  }

  /**
   * Свой буфер, глубже стены по списку. Так тело закрывает кладку. Лист стоит
   * на тех же ногах.
   */
  draw(): void {
    if (this.fallState) {
      this.drawDeath();
      return;
    }
    this.blood.clear();
    this.deathSprite?.setVisible(false);
    this.applyDepartDepth();
    const sprite = this.sprite;
    if (sprite) {
      sprite.setVisible(true);
      sprite.setAngle(0);
      sprite.setAlpha(this.alpha);
      const scale = this.departing ? this.departScale : 1;
      const bob = this.departing ? this.departBob : 0;
      sprite.setScale(scale * this.sheetScale());
      sprite.setPosition(this.cx, Math.round(this.feetY - bob));
      if (this.departing) {
        this.showDepart(sprite);
        this.paintDepartWater(sprite);
        return;
      }
      this.dropWater(sprite);
      if (this.firing) {
        this.showAim(sprite);
        return;
      }
      const key = soldierAnimKey(this.clipName());
      sprite.setFlipX(this.face < 0 && this.turns());
      if (this.clip !== key) {
        this.clip = key;
        sprite.play(key);
      }
      return;
    }
    const gfx = this.gfx;
    gfx.clear();
    gfx.setVisible(true);
    gfx.setPosition(0, 0);
    gfx.setAngle(0);
    gfx.fillStyle(this.fill, this.alpha);
    if (this.angle === 0) {
      const scale = this.departing ? this.departScale : 1;
      const bob = this.departing ? this.departBob : 0;
      const w = this.bodyW * scale;
      const h = this.bodyH * scale;
      const sunk = this.departing && this.wading;
      const shown = sunk ? h * 0.5 : h;
      const top = this.feetY - bob - h;
      if (this.departing) {
        if (sunk && this.wakeDue) {
          this.wake.touch(this.cx, top + shown + bob, scale);
        }
        this.wake.paint(gfx);
        this.wakeDue = false;
      }
      gfx.fillStyle(this.fill, this.alpha);
      gfx.fillRect(this.cx - w / 2, top, w, shown);
      return;
    }
    gfx.save();
    gfx.translateCanvas(this.cx, this.cy);
    gfx.rotateCanvas(Phaser.Math.DegToRad(this.angle));
    gfx.fillRect(-this.bodyW / 2, -this.bodyH / 2, this.bodyW, this.bodyH);
    gfx.restore();
  }

  /** Ролик до земли, затем труп. Лужа появляется вместе с трупом. */
  private drawDeath(): void {
    const fall = this.fallState;
    const sprite = this.deathSprite;
    if (!fall || !sprite) {
      return;
    }
    if (this.sprite) {
      clearWade(this.sprite);
    }
    this.wake.clear();
    this.wakeDue = false;
    this.sprite?.setVisible(false);
    this.gfx.clear();
    this.gfx.setVisible(false);
    const frame = Math.min(
      soldierDeath.frames - 1,
      Math.floor(fall.elapsed / deathFall.frameMs),
    );
    if (fall.corpse) {
      if (sprite.texture.key !== soldierDead.key) {
        sprite.setTexture(soldierDead.key);
      }
      sprite.setOrigin(soldierDead.originX, soldierDead.originY);
    } else {
      if (sprite.texture.key !== soldierDeath.key) {
        sprite.setTexture(soldierDeath.key);
      }
      sprite.setFrame(frame);
      sprite.setOrigin(soldierDeath.footX, soldierDeath.footY);
    }
    sprite.setPosition(this.cx, this.feetY);
    sprite.setAngle(fall.angle);
    sprite.setScale(soldierDeath.scale);
    sprite.setFlipX(false);
    sprite.setAlpha(1);
    sprite.setVisible(true);
    this.paintBlood(fall.corpse, fall.angle);
  }

  /**
   * Лужа под туловищем. Плоская на земле, центр едет вместе с повёрнутым телом.
   */
  private paintBlood(show: boolean, angle: number): void {
    const gfx = this.blood;
    gfx.clear();
    if (!show) {
      return;
    }
    const scale = soldierDeath.scale;
    const torso = turn(deathTorso.x * scale, deathTorso.y * scale, angle);
    const cx = Math.round(this.cx + torso.x);
    const cy = Math.round(this.feetY + torso.y);
    this.blob(gfx, cx, cy, 16, 6, palette.bloodDeep);
    this.blob(gfx, cx, cy, 9, 3, palette.blood);
    const left = turn(-7 * scale, -3 * scale, angle);
    const right = turn(6 * scale, 2 * scale, angle);
    this.blob(
      gfx,
      Math.round(cx + left.x),
      Math.round(cy + left.y),
      4,
      2,
      palette.blood,
    );
    this.blob(
      gfx,
      Math.round(cx + right.x),
      Math.round(cy + right.y),
      3,
      2,
      palette.bloodDeep,
    );
  }

  private blob(
    gfx: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: number,
  ): void {
    gfx.fillStyle(color, 1);
    for (let dy = -ry; dy <= ry; dy += 1) {
      const span = 1 - (dy * dy) / (ry * ry);
      if (span <= 0) {
        continue;
      }
      const half = Math.round(rx * Math.sqrt(span));
      gfx.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
    }
  }

  setAlpha(alpha: number): void {
    this.alpha = alpha;
  }

  /**
   * Пиксель кадра непрозрачный. Мигание после ранения альфу спрайта роняет,
   * но дырки в текстуре от этого не появляются: ствол под телом не кладётся.
   */
  covers(x: number, y: number): boolean {
    const sprite = this.sprite;
    if (!sprite) {
      const left = this.cx - this.bodyW / 2;
      const top = this.cy - this.bodyH / 2;
      return (
        x >= left && x < left + this.bodyW && y >= top && y < top + this.bodyH
      );
    }
    const ink = this.frameInk(sprite);
    if (!ink) {
      return false;
    }
    const { frameWidth, frameHeight } = soldierSheet;
    let lx = Math.round((x - this.cx) / sprite.scaleX + frameWidth / 2);
    const ly = Math.round((y - this.feetY) / sprite.scaleY + frameHeight);
    if (sprite.flipX) {
      lx = frameWidth - 1 - lx;
    }
    if (lx < 0 || ly < 0 || lx >= frameWidth || ly >= frameHeight) {
      return false;
    }
    return ink[ly * frameWidth + lx] === 1;
  }

  private frameInk(sprite: Phaser.GameObjects.Sprite): Uint8Array | null {
    const name = sprite.frame.name;
    if (this.ink && this.inkName === name) {
      return this.ink;
    }
    const image = sprite.frame.source.image;
    if (!image) {
      return null;
    }
    const { frameWidth, frameHeight } = soldierSheet;
    const canvas = document.createElement('canvas');
    canvas.width = frameWidth;
    canvas.height = frameHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.drawImage(
      image,
      sprite.frame.cutX,
      sprite.frame.cutY,
      frameWidth,
      frameHeight,
      0,
      0,
      frameWidth,
      frameHeight,
    );
    const data = ctx.getImageData(0, 0, frameWidth, frameHeight).data;
    const ink = new Uint8Array(frameWidth * frameHeight);
    for (let i = 0; i < ink.length; i += 1) {
      ink[i] = (data[i * 4 + 3] ?? 0) >= 128 ? 1 : 0;
    }
    this.ink = ink;
    this.inkName = name;
    return ink;
  }

  /** Центр и размер хитбокса. Подбор смотрит на тело, не на кнопку. */
  body(): { x: number; y: number; w: number; h: number } {
    return { x: this.cx, y: this.cy, w: this.bodyW, h: this.bodyH };
  }

  /**
   * Стойка у текущих ступней. Колено прямоугольник не сжимает: это поза, не
   * укрытие.
   */
  hurtBox(): { left: number; right: number; top: number; bottom: number } {
    return {
      left: this.cx - soldierBox.width / 2,
      right: this.cx + soldierBox.width / 2,
      top: this.feetY - soldierBox.height,
      bottom: this.feetY,
    };
  }

  /** Верх прямоугольника. Граната вылетает отсюда, стена точку не подменяет. */
  muzzlePoint(): { x: number; y: number } {
    return { x: this.cx, y: this.cy - this.bodyH / 2 };
  }

  private sheetScale(): number {
    return this.view?.track.projected ? playerScale : 1;
  }

  /** Плечо или грудь. Отсюда чёрное дуло идёт к вспышке. */
  gripPoint(): { x: number; y: number } {
    if (!this.sprite) {
      return this.muzzlePoint();
    }
    const side = this.aimSide();
    const { frameHeight } = soldierSheet;
    const grip = this.kneeling
      ? { x: side * 4, y: 22 }
      : side === 0
        ? { x: 0, y: 18 }
        : { x: side * 2, y: 18 };
    return {
      x: Math.round(this.cx + grip.x * this.sheetScale()),
      y: Math.round(this.feetY + (grip.y - frameHeight) * this.sheetScale()),
    };
  }

  /**
   * Передний край, не спина. Прямо — макушка в поле.
   * Вбок — грудь кадра, который смотрит в сторону выстрела.
   * Точка ещё сдвигается к кресту, чтобы язык не лежал на теле.
   */
  barrelPoint(): { x: number; y: number } {
    if (!this.sprite) {
      return this.muzzlePoint();
    }
    const side = this.aimSide();
    const { frameHeight } = soldierSheet;
    const front =
      this.kneeling && side !== 0
        ? { x: side * 14, y: 16 }
        : side === 0
          ? { x: 0, y: this.kneeling ? 6 : 4 }
          : { x: side * 8, y: 12 };
    const raw = {
      x: this.cx + front.x * this.sheetScale(),
      y: this.feetY + (front.y - frameHeight) * this.sheetScale(),
    };
    const dx = this.aimX - raw.x;
    const dy = this.aimY - raw.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nudge = Math.min(6, dist / 2);
    return {
      x: Math.round(raw.x + (dx / dist) * nudge),
      y: Math.round(raw.y + (dy / dist) * nudge),
    };
  }

  private startRoll(dir: -1 | 1): boolean {
    const view = this.view;
    if (!view) {
      return false;
    }
    this.roll = {
      dir,
      duration: rollMove.short.durationMs,
      elapsed: 0,
      distance: rollMove.short.distance * this.speedScale,
      originX: this.trackX,
    };
    this.kneeling = false;
    this.firing = false;
    this.gait = 'stand';
    this.face = dir;
    this.runLatched = false;
    this.clip = '';
    this.place();
    return true;
  }

  private faceInput(input: MoveInput): void {
    if (input.right) {
      this.face = 1;
    } else if (input.left) {
      this.face = -1;
    }
  }

  /** Три клетки от ног, две по высоте поля. Вбок корпус зеркалится, как шаг. */
  private look(aimX: number, aimY: number): void {
    const view = this.view;
    if (!view) {
      return;
    }
    this.aimX = aimX;
    this.aimY = aimY;
    const field = view.field;
    const band = Math.max(36, view.width * aimFan.across);
    const dx = aimX - this.cx;
    const across = dx < -band ? 0 : dx > band ? 2 : 1;
    const high = aimY < field.y + field.height * aimFan.lowFromTop;
    this.aimColumn = across + (high ? 3 : 0);
  }

  /** -1 влево, 1 вправо, 0 прямо в поле. */
  private aimSide(): -1 | 0 | 1 {
    const across = this.aimColumn % 3;
    if (across === 0) {
      return -1;
    }
    if (across === 2) {
      return 1;
    }
    return 0;
  }

  /**
   * Прямо — стойка или колено, спиной в поле.
   * Вбок — один кадр шага. Он нарисован вправо, влево зеркало, как у хода.
   * Колено своего бокового кадра не имеет: зеркало переносит ствол, он
   * нарисован влево.
   */
  private showAim(sprite: Phaser.GameObjects.Sprite): void {
    const side = this.aimSide();
    if (this.kneeling || side === 0) {
      sprite.setFlipX(this.kneeling && side > 0);
      const key = soldierAnimKey(this.kneeling ? 'kneel' : 'stand');
      if (this.clip !== key) {
        this.clip = key;
        sprite.play(key);
      }
      return;
    }
    sprite.setFlipX(side < 0);
    const key = 'aim-side';
    if (this.clip === key) {
      return;
    }
    this.clip = key;
    sprite.anims.stop();
    sprite.setFrame(aimSideFrame);
  }

  /**
   * На дорожке фигура перед забором. За его макушкой она уже в поле и
   * рисуется за кладкой, чтобы не висеть поверх стены.
   */
  private applyDepartDepth(): void {
    const view = this.view;
    const intoField =
      this.departing && view !== null && this.feetY <= wallTopY(view.track);
    const depth = intoField ? 3.45 : 4.5;
    this.sprite?.setDepth(depth);
    this.gfx.setDepth(depth);
  }

  /** Спина в поле. Кадры стойки чуть живее, пока фигура уходит вглубь. */
  private showDepart(sprite: Phaser.GameObjects.Sprite): void {
    sprite.setFlipX(false);
    const clip = soldierClips.stand;
    const index =
      Math.floor((this.departT * motion.departMs) / 90) % clip.frames;
    const frame = clip.row * soldierSheet.columns + index;
    if (this.clip !== 'depart') {
      this.clip = 'depart';
      sprite.anims.stop();
    }
    sprite.setFrame(frame);
  }

  /** Стойка смотрит в поле. Зеркало только у хода: шаг, бег, перекат. */
  private turns(): boolean {
    const name = this.clipName();
    return name === 'walk' || name === 'run' || name === 'rollShort';
  }

  private clipName(): SoldierClipName {
    if (this.roll) {
      return 'rollShort';
    }
    if (this.kneeling) {
      return 'kneel';
    }
    if (this.gait === 'run') {
      return 'run';
    }
    if (this.gait === 'walk') {
      return 'walk';
    }
    return 'stand';
  }

  private applyPose(): void {
    const next: Pose = this.roll ? 'roll' : this.kneeling ? 'kneel' : 'stand';
    if (next !== this.pose) {
      this.pose = next;
      this.bodyH =
        next === 'stand'
          ? soldierBox.height
          : next === 'kneel'
            ? soldierBox.height * kneelScale
            : soldierBox.height * 0.42;
      this.bodyW = next === 'roll' ? soldierBox.width * 1.35 : soldierBox.width;
      this.fill = next === 'roll' ? palette.soldierRoll : palette.soldier;
    }
    const t = this.roll
      ? Math.min(1, this.roll.elapsed / this.roll.duration)
      : 0;
    this.angle = this.roll ? this.roll.dir * t * 360 : 0;
  }

  /**
   * В воде — срез по пояс и след. На суше след ещё догорает.
   * Фигура следа чуть выше солдата, чтобы кромка легла на тело.
   */
  private paintDepartWater(sprite: Phaser.GameObjects.Sprite): void {
    const gfx = this.gfx;
    const line = this.wading ? wadeCrop(sprite) : null;
    if (!line) {
      clearWade(sprite);
    }
    if (!line && !this.wake.alive) {
      gfx.clear();
      gfx.setVisible(false);
      this.wakeDue = false;
      return;
    }
    gfx.setVisible(true);
    gfx.setPosition(0, 0);
    gfx.setDepth(sprite.depth + 0.01);
    gfx.clear();
    if (line && this.wakeDue) {
      this.wake.touch(line.x, line.y + this.departBob, sprite.scaleY);
    }
    this.wake.paint(gfx);
    if (line) {
      paintWade(gfx, sprite, this.alpha);
    }
    this.wakeDue = false;
  }

  /** Срез и след не остаются на следующей стойке. */
  private dropWater(sprite: Phaser.GameObjects.Sprite): void {
    if (!sprite.isCropped && !this.gfx.visible) {
      return;
    }
    clearWade(sprite);
    this.wake.clear();
    this.gfx.clear();
    this.gfx.setVisible(false);
    this.wakeDue = false;
  }

  /**
   * Вход, когда и ступни, и поясница уже в воде.
   * Выход — когда ступни снова на суше.
   */
  private senseWater(x: number): void {
    if (!this.waterAt) {
      this.wading = false;
      return;
    }
    const rise = soldierSheet.frameHeight * this.departScale * 0.5;
    const feet = this.wetAt(x, this.feetY);
    const waist = this.wetAt(x, this.feetY - rise);
    if (this.wading) {
      this.wading = feet;
    } else {
      this.wading = feet && waist;
    }
  }

  /** Большинство проб в ряду — вода, берег с рваным краем не мигает. */
  private wetAt(x: number, y: number): boolean {
    const probe = this.waterAt;
    if (!probe) {
      return false;
    }
    let wet = 0;
    for (const dx of [-4, 0, 4]) {
      if (probe(x + dx, y)) {
        wet += 1;
      }
    }
    return wet >= 2;
  }
}

/** Поворот смещения по часовой, как угол спрайта. y экрана растёт вниз. */
function turn(dx: number, dy: number, deg: number): { x: number; y: number } {
  const t = (deg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}
