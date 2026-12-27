import Phaser from 'phaser';
import type { Rect } from '../layout';
import { mouseInFrame } from '../mobile-landscape';
import { TouchLayer, type TouchChrome } from './touch';

export type MoveInput = {
  left: boolean;
  right: boolean;
  shift: boolean;
  kneel: boolean;
  ctrl: boolean;
  firing: boolean;
  dirPressed: boolean;
  shiftPressed: boolean;
  ctrlPressed: boolean;
  grenadePressed: boolean;
};

/**
 * Клавиатура ног и точка прицела. Правая кнопка — отдельный щелчок гранаты.
 * Палец добавляет те же флаги. Палец на кресте стреляет, пока солдат не
 * шагает, не бежит и не катится.
 */
export class Controls {
  private readonly scene: Phaser.Scene;
  private readonly touch: TouchLayer;
  /**
   * В бою стрелка спрятана: вместо неё крест. На паузе и проигрыше нужна по
   * всему экрану. На кругах паузы, помощи и настроек — рука.
   */
  private cursor: 'none' | 'default' | 'pointer' = 'none';
  /** Пауза и проигрыш: стрелка, пока мышь не над угловой кнопкой. */
  private arrow = false;
  /** Мышь на круге паузы, помощи или настроек. */
  private overCorner = false;
  private mousePoint: { x: number; y: number } | null = null;
  /** Короткий щелчок или пробел между двумя кадрами. */
  private firePressed = false;
  private keys!: {
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    leftArrow: Phaser.Input.Keyboard.Key;
    rightArrow: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    downArrow: Phaser.Input.Keyboard.Key;
    shift: Phaser.Input.Keyboard.Key;
    ctrl: Phaser.Input.Keyboard.Key;
    fire: Phaser.Input.Keyboard.Key;
    grenade: Phaser.Input.Keyboard.Key;
    esc: Phaser.Input.Keyboard.Key;
  };

  constructor(scene: Phaser.Scene, onRightClick: () => void) {
    this.scene = scene;
    this.touch = new TouchLayer(scene);
    const keyboard = scene.input.keyboard;
    if (!keyboard) {
      throw new Error('Клавиатура нужна: ей ходят ноги');
    }

    const cursors = keyboard.createCursorKeys();
    this.keys = {
      left: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      leftArrow: cursors.left,
      rightArrow: cursors.right,
      down: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      downArrow: cursors.down,
      shift: cursors.shift,
      ctrl: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.CTRL),
      fire: cursors.space,
      grenade: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.G),
      esc: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
    };
    keyboard.addCapture('LEFT,RIGHT,UP,DOWN,SHIFT,SPACE,A,D,S,G');
    this.keys.fire.on('down', () => {
      this.firePressed = true;
    });
    scene.input.mouse?.disableContextMenu();
    scene.input.setDefaultCursor('none');

    scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch || !this.touch.mouseLive()) {
        return;
      }
      const { worldX: x, worldY: y } = pointer;
      this.syncCursor(x, y, false);
      if (this.touch.blocksMouse() || this.overCorner) {
        return;
      }
      this.touch.placeAim(x, y);
    });
    scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (
        pointer.wasTouch ||
        !this.touch.mouseLive() ||
        this.touch.blocksMouse()
      ) {
        return;
      }
      const { worldX: x, worldY: y } = pointer;
      this.syncCursor(x, y, false);
      if (this.overCorner) {
        return;
      }
      this.touch.placeAim(x, y);
      if (pointer.button === 0) {
        this.firePressed = true;
      } else if (pointer.button === 2) {
        onRightClick();
      }
    });
  }

  /**
   * Бой, пауза, экран смерти или слой спрятан. Палец читает это раньше жестов.
   */
  setChrome(mode: TouchChrome): void {
    this.touch.setChrome(mode);
    this.arrow = mode === 'down' || mode === 'pause';
    const pointer = this.scene.input.activePointer;
    const point = this.mousePoint;
    if (pointer.wasTouch || !point) {
      this.syncCursor(pointer.worldX, pointer.worldY, pointer.wasTouch);
    } else {
      this.syncCursor(point.x, point.y, false);
    }
  }

  /**
   * Рука на кругах в углу. Иначе стрелка на паузе и проигрыше, в бою курсор
   * спрятан. Касание стрелку не включает.
   */
  private syncCursor(x: number, y: number, fromTouch: boolean): void {
    if (!fromTouch && (x !== this.mousePoint?.x || y !== this.mousePoint.y)) {
      this.mousePoint = { x, y };
    }
    this.overCorner =
      !fromTouch &&
      (this.touch.overPause(x, y) ||
        this.touch.overHelp(x, y) ||
        this.touch.overSettings(x, y));
    let cursor: 'none' | 'default' | 'pointer' = 'none';
    if (this.overCorner) {
      cursor = 'pointer';
    } else if (this.arrow) {
      cursor = 'default';
    }
    if (cursor === this.cursor) {
      return;
    }
    this.cursor = cursor;
    this.scene.input.setDefaultCursor(cursor);
  }

  /** Размер кадра и прямоугольник, внутри которого живёт крест. */
  setFrame(
    width: number,
    height: number,
    aimRect: Rect,
    hudTop: number,
    left = 0,
    top = 0,
  ): void {
    const canvas = this.scene.game.canvas.getBoundingClientRect();
    this.touch.setFrame(width, height, aimRect, hudTop, left, top, canvas);
    const mouse = this.scene.input.mousePointer;
    if (
      !mouse?.event ||
      !('clientX' in mouse.event) ||
      !this.touch.mouseAiming() ||
      !canvas.width ||
      !canvas.height
    ) {
      return;
    }
    const { x, y } = mouseInFrame(mouse.event, canvas, {
      x: left,
      y: top,
      width,
      height,
    });
    this.syncCursor(x, y, false);
    if (!this.overCorner && !this.touch.blocksMouse()) {
      this.touch.placeAim(x, y);
    }
  }

  restoreAim(point: { x: number; y: number }): void {
    this.touch.restoreAim(point);
  }

  get pointer(): { x: number; y: number } | null {
    return this.touch.aimPoint();
  }

  /** Крест прячется, пока курсор — рука на кнопке в углу. */
  hidesAim(): boolean {
    return this.overCorner;
  }

  escPressed(): boolean {
    return (
      Phaser.Input.Keyboard.JustDown(this.keys.esc) || this.touch.takePause()
    );
  }

  helpPressed(): boolean {
    return this.touch.takeHelp();
  }

  settingsPressed(): boolean {
    return this.touch.takeSettings();
  }

  /** Телефон показывает жесты, компьютер — клавиши. */
  fingerHints(): boolean {
    return this.touch.fingerHints();
  }

  /**
   * rolling — кувырок ещё едет, даже если стик уже отпущен. С такого креста
   * очередь не идёт.
   */
  sample(rolling = false): MoveInput {
    const finger = this.touch.sample();
    const left =
      this.keys.left.isDown || this.keys.leftArrow.isDown || finger.left;
    const right =
      this.keys.right.isDown || this.keys.rightArrow.isDown || finger.right;
    const moving = left !== right || finger.locomoting || rolling;
    const aimFire = finger.aimHeld && !moving;
    this.touch.noteAimFire(aimFire);
    const mouse = this.scene.input.mousePointer;
    const firePressed = this.firePressed;
    this.firePressed = false;
    const mouseFire =
      !!mouse &&
      !mouse.wasTouch &&
      mouse.primaryDown &&
      this.touch.mouseLive() &&
      !this.touch.blocksMouse();
    return {
      left,
      right,
      shift: this.keys.shift.isDown || finger.shift,
      kneel:
        this.keys.down.isDown || this.keys.downArrow.isDown || finger.kneel,
      ctrl: this.keys.ctrl.isDown,
      firing: firePressed || mouseFire || this.keys.fire.isDown || aimFire,
      dirPressed:
        Phaser.Input.Keyboard.JustDown(this.keys.left) ||
        Phaser.Input.Keyboard.JustDown(this.keys.right) ||
        Phaser.Input.Keyboard.JustDown(this.keys.leftArrow) ||
        Phaser.Input.Keyboard.JustDown(this.keys.rightArrow),
      shiftPressed:
        Phaser.Input.Keyboard.JustDown(this.keys.shift) || finger.shiftPressed,
      ctrlPressed:
        Phaser.Input.Keyboard.JustDown(this.keys.ctrl) || finger.ctrlPressed,
      grenadePressed:
        Phaser.Input.Keyboard.JustDown(this.keys.grenade) ||
        finger.grenadePressed,
    };
  }
}
