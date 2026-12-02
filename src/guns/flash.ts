import Phaser from 'phaser';
import { palette } from '../constants';

/**
 * Чёрное дуло и анимированный язык вспышки. Под солдатом и только по
 * прозрачным пикселям кадра.
 */
export class MuzzleFlash {
  /** Язык вспышки у прицела. */
  readonly tongue: Phaser.GameObjects.Graphics;
  /** Чёрная линия от хвата до дула. */
  readonly bore: Phaser.GameObjects.Graphics;

  /** Цвета кадров вспышки, от тёмного к белому. Белое рисуется последним. */
  private static readonly ink: Record<string, number> = {
    D: 0xc9281f,
    R: 0xf2561d,
    O: 0xff8a2a,
    Y: 0xffe26b,
    A: 0xfff3a6,
    W: 0xffffff,
  };

  private static readonly order = 'DROAYW';

  /**
   * Ядро — левый край белых пикселей. Плюс по x смотрит в выстрел.
   */
  private static readonly sheets: {
    anchorX: number;
    anchorY: number;
    rows: string[];
  }[] = [
    {
      anchorX: 2,
      anchorY: 5.5,
      rows: [
        '.........RRR...........',
        '........RYYR...........',
        'RR....RRYYR............',
        'RYRRRRYAAR.............',
        'RAAAAAWWWYRRR..........',
        'RAWWWWWWWWAAYRRRRRRRRRR',
        'RAWWWWWWAAAAYRRRRRRRRRR',
        'RAAAAWWYRRRRR..........',
        'RYRRRYAR...............',
        'RR...RYYR..............',
        '......RRYR.............',
        '........R..............',
      ],
    },
    {
      anchorX: 2,
      anchorY: 6.5,
      rows: [
        '.........R..................',
        '.......RRR..................',
        '......RYYR..................',
        '.R...RYYR...................',
        'RYRRRYAR....................',
        'RAAAAWWYRRRRRRRR............',
        'RAWWWWWWAAAAAAAYRRRRRRRRRRRR',
        'RAWWWWWWWWAAAAAYRRRRRRRRRRRR',
        'RAAAAAWWWYRRRRRR............',
        'RYRRRRYAAR..................',
        'RR....RRYYR.................',
        '........RR..................',
      ],
    },
    {
      anchorX: 2,
      anchorY: 5.5,
      rows: [
        '........RR...............',
        '.......RYR...............',
        '.R...RRYYR...............',
        'RYRRRYAAR................',
        'RAAAAWWWYRRRRRR..........',
        'RAWWWWWWWAAAAAYRRRRRRRRRR',
        'RAWWWWWWWAAAAAYRRRRRRRRRR',
        'RAAAAAWWYRRRRRR..........',
        'RRRRRRYAR................',
        '......RYYR...............',
        '.......RRYR..............',
        '.........R...............',
      ],
    },
    {
      anchorX: 2,
      anchorY: 4.5,
      rows: [
        '........RR............',
        '.R....RRYR............',
        'RYRRRRYAR.............',
        'RAAAAAWWYRRRR.........',
        'RAWWWWWWWAAAYRRRRRRRRR',
        'RAWWWWWWWAAAYRRRRRRRRR',
        'RAAAAWWWYRRRR.........',
        'RYRRRYWAR.............',
        '.R...RYAR.............',
        '......RRYR............',
        '........RR............',
      ],
    },
  ];

  private static readonly frames = MuzzleFlash.compileFrames();

  constructor(scene: Phaser.Scene) {
    this.tongue = scene.add.graphics().setDepth(4.6);
    this.bore = scene.add.graphics().setDepth(4.4);
  }

  clear(): void {
    this.tongue.clear();
    this.bore.clear();
  }

  /**
   * Чёрное дуло от тела до белого ядра. По непрозрачным пикселям кадра не
   * кладётся.
   */
  paintLine(
    from: { x: number; y: number },
    to: { x: number; y: number },
    covered: (x: number, y: number) => boolean,
  ): void {
    const gfx = this.bore;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) {
      return;
    }
    const steps = Math.max(1, Math.round(dist));
    gfx.fillStyle(palette.black, 1);
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = Math.round(from.x + dx * t);
      const y = Math.round(from.y + dy * t);
      if (
        covered(x, y) ||
        covered(x + 1, y) ||
        covered(x, y + 1) ||
        covered(x + 1, y + 1)
      ) {
        continue;
      }
      gfx.fillRect(x, y, 2, 2);
    }
  }

  /** Четыре кадра вспышки. Белое ядро у дула, луч смотрит вправо на рисунке. */
  paintTongue(
    from: { x: number; y: number },
    aimX: number,
    aimY: number,
    hot: boolean,
    along: number,
    across: number,
    now: number,
  ): void {
    const gfx = this.tongue;
    const dx = aimX - from.x;
    const dy = aimY - from.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;
    const rate = hot ? 40 : 70;
    const frame =
      MuzzleFlash.frames[Math.floor(now / rate) % MuzzleFlash.frames.length];
    const aAlong = Math.max(1, Math.round(along));
    const aAcross = Math.max(1, Math.round(across));
    const upscale = aAlong !== 1 || aAcross !== 1;
    for (const dot of frame.pixels) {
      gfx.fillStyle(dot.color, 1);
      if (!upscale) {
        gfx.fillRect(
          Math.round(from.x + dot.x * ux + dot.y * px),
          Math.round(from.y + dot.x * uy + dot.y * py),
          1,
          1,
        );
        continue;
      }
      for (let j = 0; j < aAcross; j += 1) {
        for (let i = 0; i < aAlong; i += 1) {
          const lx = dot.x * aAlong + i;
          const ly = dot.y * aAcross + j;
          gfx.fillRect(
            Math.round(from.x + lx * ux + ly * px),
            Math.round(from.y + lx * uy + ly * py),
            1,
            1,
          );
        }
      }
    }
  }

  private static compileFrames(): {
    pixels: { x: number; y: number; color: number; rank: number }[];
  }[] {
    const { ink, order, sheets } = MuzzleFlash;
    return sheets.map((sheet) => {
      const pixels: {
        x: number;
        y: number;
        color: number;
        rank: number;
      }[] = [];
      sheet.rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x += 1) {
          const color = ink[row[x]];
          if (color === undefined) {
            continue;
          }
          pixels.push({
            x: x - sheet.anchorX,
            y: y - sheet.anchorY,
            color,
            rank: order.indexOf(row[x]),
          });
        }
      });
      pixels.sort((a, b) => a.rank - b.rank);
      return { pixels };
    });
  }
}
