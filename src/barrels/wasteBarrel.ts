import Phaser from 'phaser';
import { palette } from '../palette';
import { blit } from '../gfx/blit';
import { hash, Pix } from '../gfx/pix';
import type { Rect } from '../layout';
import type { BarrelFx } from './barrel';
import type { BarrelMark } from './barrels.types';
import {
  LiquidBarrel,
  type BarrelSheet,
  type LiquidTune,
} from './liquidBarrel';
import { SludgeSplash } from './sludgeSplash';

const puddleW = 36;
const puddleH = 14;

type Lobe = {
  u: number;
  v: number;
  rx: number;
  ry: number;
  color: number;
};

/**
 * Железная бочка с отходами. Зелёный лист без знаков, глубина его не
 * уменьшает. Искры и отверстия как у топлива. Слом не горит: верх
 * летит кусками, из разрыва брызжет зелёная жижа. Нижняя половина
 * и лужа вокруг подошвы остаются.
 */
export class WasteBarrel extends LiquidBarrel {
  static readonly sheet: BarrelSheet = {
    key: 'waste-barrel',
    url: 'assets/barrels/waste-barrel.png',
  };

  static readonly tune: LiquidTune = {
    sheet: WasteBarrel.sheet.key,
    prefix: 'waste-skin',
    hp: 6,
    score: 500,
    end: 'spill',
    holeEvery: 3,
    remains: 0.5,
  };

  private readonly puddle: Phaser.GameObjects.Image;
  private readonly splash: SludgeSplash;

  static load(scene: Phaser.Scene): void {
    scene.load.image(WasteBarrel.sheet.key, WasteBarrel.sheet.url);
  }

  constructor(
    scene: Phaser.Scene,
    index: number,
    mark: BarrelMark,
    layer: Phaser.GameObjects.Container,
    fx: BarrelFx,
  ) {
    super(scene, index, mark, layer, fx, WasteBarrel.tune);
    const key = `waste-puddle-${index}`;
    blit(scene, key, paintSludge(index));
    this.puddle = scene.add
      .image(0, 0, key)
      .setOrigin(0.5, 0.5)
      .setVisible(false);
    layer.add(this.puddle);
    layer.moveBelow(this.puddle, this.image);
    this.splash = new SludgeSplash(scene);
  }

  place(field: Rect): void {
    super.place(field);
    this.seat();
  }

  step(delta: number): void {
    super.step(delta);
    this.splash.step(delta);
    if (this.whole) {
      return;
    }
    this.seat();
  }

  /** Жижа из середины листа, где рвётся верх. */
  protected spilled(_x: number, _y: number): void {
    this.splash.burst(this.x, this.y);
  }

  /** Середина лужи на нижнем плотном пикселе, не на пустом крае холста. */
  private seat(): void {
    this.puddle.setPosition(Math.round(this.x), this.sole());
    this.puddle.setVisible(!this.whole);
  }

  private sole(): number {
    const top = Math.round(this.y - this.h / 2);
    const mask = this.mask;
    if (!mask || this.w < 1 || this.h < 1) {
      return top + this.h - 1;
    }
    for (let y = this.h - 1; y >= 0; y -= 1) {
      const row = y * this.w;
      for (let x = 0; x < this.w; x += 1) {
        if (mask[row + x] === 1) {
          return top + y;
        }
      }
    }
    return top + this.h - 1;
  }
}

/** Неровная жижа вокруг середины кадра. Форма от номера бочки. */
function paintSludge(seed: number): Pix {
  const pix = new Pix(puddleW, puddleH);
  const lobes: readonly Lobe[] = [
    { u: 0.5, v: 0.5, rx: 13, ry: 5, color: palette.grassDark },
    { u: 0.24, v: 0.48, rx: 6, ry: 4, color: palette.grass },
    { u: 0.76, v: 0.52, rx: 6, ry: 4, color: palette.leaf },
    { u: 0.42, v: 0.28, rx: 5, ry: 3, color: palette.grassDeep },
    { u: 0.58, v: 0.74, rx: 5, ry: 3, color: palette.grassLite },
  ];
  lobes.forEach((lobe, i) => {
    const jx = (hash(seed, i) % 3) - 1;
    const jy = (hash(seed + 4, i) % 3) - 1;
    blot(
      pix,
      lobe.u * (puddleW - 1) + jx,
      lobe.v * (puddleH - 1) + jy,
      lobe.rx,
      lobe.ry,
      lobe.color,
      seed + i * 9,
    );
  });
  wet(pix, seed);
  return pix;
}

function blot(
  pix: Pix,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: number,
  salt: number,
): void {
  if (rx <= 0 || ry <= 0) {
    return;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x0 = Math.floor(cx - rx - 2);
  const x1 = Math.ceil(cx + rx + 2);
  const y0 = Math.floor(cy - ry - 2);
  const y1 = Math.ceil(cy + ry + 2);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const n = hash(x + salt, y);
      const wobble = ((n % 7) - 3) * 0.07;
      const d = (dx * dx) / rx2 + (dy * dy) / ry2;
      if (d > 1 + wobble) {
        continue;
      }
      if (d > 0.55 && n % 4 === 0) {
        continue;
      }
      let tone = color;
      if (n % 8 === 0) {
        tone = palette.grassDeep;
      } else if (n % 5 === 0) {
        tone = palette.grassLite;
      }
      pix.px(x, y, tone);
    }
  }
}

/** Блик по кромке и редкие светлые крапины. */
function wet(pix: Pix, seed: number): void {
  const { w, h, data } = pix;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = (y * w + x) * 4;
      if (data[i + 3]! < 128) {
        continue;
      }
      const above = data[((y - 1) * w + x) * 4 + 3]!;
      const n = hash(x + seed, y);
      if (above < 128 && n % 2 === 0) {
        pix.px(x, y, palette.grenadeArc);
        continue;
      }
      if (n % 11 === 0) {
        pix.px(x, y, palette.grassLite);
      }
    }
  }
}
