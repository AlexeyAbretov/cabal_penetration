import Phaser from 'phaser';
import { clampToRect, type Rect } from '../layout';
import { defaultAimStyle, type AimStyle } from './aim-style';

/**
 * Прерывистый крест. Вид задаёт сцена через AimStyle.
 */
export class Aim {
  /**
   * Вспышка попадания в кресте. Восемь кадров 92×69.
   * Кадр 25 мс: облако разгорается и рассыпается за 200 мс.
   * Пока ролик идёт, новый выстрел его не обрывает — иначе очередь видела бы
   * только вспышку в центре.
   * На экране кадр вписан в прямоугольник креста ствола,
   * который выстрелил.
   */
  static readonly hitFlash = {
    key: 'hit-flash',
    url: 'assets/hit-flash.png',
    frameWidth: 92,
    frameHeight: 69,
    frames: 8,
    frameMs: 25,
  } as const;

  static loadHitFlash(scene: Phaser.Scene): void {
    const sheet = Aim.hitFlash;
    if (scene.textures.exists(sheet.key)) {
      return;
    }
    scene.load.spritesheet(sheet.key, sheet.url, {
      frameWidth: sheet.frameWidth,
      frameHeight: sheet.frameHeight,
    });
  }

  x = 0;
  y = 0;
  private style: AimStyle = defaultAimStyle;
  private burst: Phaser.GameObjects.Sprite | null = null;
  private burstLife = 0;
  /** Над кнопками угла крест не рисуется. Точка прицела остаётся. */
  private shown = true;
  private readonly scene: Phaser.Scene;
  private readonly gfx: Phaser.GameObjects.Graphics;
  protected thickness = 2;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.gfx = scene.add.graphics().setDepth(5);
  }

  aimAt(x: number, y: number, field: Rect): void {
    const point = clampToRect(x, y, field);
    this.x = point.x;
    this.y = point.y;
    this.placeBurst();
  }

  setStyle(style: AimStyle): void {
    this.style = style;
    this.placeBurst();
    this.draw();
  }

  /** Над паузой, помощью и настройками крест пропадает. */
  setShown(shown: boolean): void {
    if (shown === this.shown) {
      return;
    }
    this.shown = shown;
    if (shown) {
      this.draw();
      return;
    }
    this.gfx.clear();
  }

  /** Попадание в дырке креста. Ролик облака, пока предыдущий не догорел. */
  flash(): void {
    if (this.burst || !this.scene.textures.exists(Aim.hitFlash.key)) {
      return;
    }
    this.burst = this.scene.add
      .sprite(this.x, this.y, Aim.hitFlash.key, 0)
      .setOrigin(0.5, 0.5)
      .setDepth(4.95);
    this.burstLife = 0;
    this.placeBurst();
  }

  step(delta: number): void {
    const burst = this.burst;
    if (!burst) {
      return;
    }
    this.burstLife += delta;
    const frame = Math.floor(this.burstLife / Aim.hitFlash.frameMs);
    if (frame >= Aim.hitFlash.frames) {
      burst.destroy();
      this.burst = null;
      return;
    }
    burst.setFrame(frame);
    this.placeBurst();
  }

  /** Кадр ролика вписан в прямоугольник креста. */
  private placeBurst(): void {
    const burst = this.burst;
    if (!burst) {
      return;
    }
    const { reach, reachY } = this.style;
    const { frameWidth, frameHeight } = Aim.hitFlash;
    const scale = Math.min(
      (reach * 2) / frameWidth,
      (reachY * 2) / frameHeight,
    );
    burst
      .setPosition(Math.round(this.x), Math.round(this.y))
      .setDisplaySize(
        Math.max(1, Math.round(frameWidth * scale)),
        Math.max(1, Math.round(frameHeight * scale)),
      );
  }

  private draw(): void {
    if (!this.shown) {
      this.gfx.clear();
      return;
    }
    const x = Math.round(this.x);
    const y = Math.round(this.y);
    const { reach, reachY, gap, mark } = this.style;
    this.gfx.clear();
    this.drawSquare(x, y, reach, reachY, gap, this.thickness);
    this.drawTriangles(x, y, reach, reachY, gap, this.thickness, mark);
  }

  /** Сторона из двух штрихов: разрыв посередине, углы целые. */
  private drawSquare(
    x: number,
    y: number,
    reachX: number,
    reachY: number,
    gap: number,
    thick: number,
  ): void {
    const width = reachX * 2;
    const height = reachY * 2;
    const hole = Math.max(thick * 2, gap * 2);
    const dashX = Math.floor((width - Math.min(width - thick * 4, hole)) / 2);
    const dashY = Math.floor((height - Math.min(height - thick * 4, hole)) / 2);
    if (dashX <= 0 || dashY <= 0) {
      return;
    }
    const left = x - reachX;
    const top = y - reachY;
    const right = left + width;
    const bottom = top + height;
    this.gfx.fillStyle(0xf2e27a, 1);
    this.gfx.fillRect(left, top, dashX, thick);
    this.gfx.fillRect(right - dashX, top, dashX, thick);
    this.gfx.fillRect(left, bottom - thick, dashX, thick);
    this.gfx.fillRect(right - dashX, bottom - thick, dashX, thick);
    this.gfx.fillRect(left, top, thick, dashY);
    this.gfx.fillRect(left, bottom - dashY, thick, dashY);
    this.gfx.fillRect(right - thick, top, thick, dashY);
    this.gfx.fillRect(right - thick, bottom - dashY, thick, dashY);
  }

  /** Четыре треугольника внутрь, по одному на сторону. Цвет — у ствола. */
  private drawTriangles(
    x: number,
    y: number,
    reachX: number,
    reachY: number,
    gap: number,
    thick: number,
    color: number,
  ): void {
    const rows = Math.max(2, gap);
    this.gfx.fillStyle(color, 1);
    this.triangle(x, y - reachY + thick, rows, 0, 1);
    this.triangle(x, y + reachY - thick, rows, 0, -1);
    this.triangle(x - reachX + thick, y, rows, 1, 0);
    this.triangle(x + reachX - thick, y, rows, -1, 0);
  }

  /**
   * Основание в (x, y), остриё на dx/dy. Каждый ряд на пиксель короче с обеих
   * сторон.
   */
  private triangle(
    x: number,
    y: number,
    rows: number,
    dx: number,
    dy: number,
  ): void {
    for (let i = 0; i < rows; i += 1) {
      const span = (rows - i) * 2 - 1;
      const half = Math.floor(span / 2);
      if (dy !== 0) {
        this.gfx.fillRect(x - half, y + dy * i, span, 1);
      } else {
        this.gfx.fillRect(x + dx * i, y - half, 1, span);
      }
    }
  }
}
