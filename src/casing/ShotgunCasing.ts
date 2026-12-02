import Phaser from 'phaser';
import { CasingBase } from './CasingBase';

/** Дробовой патрон: донышко на треть длины, красный корпус, закраина. */
export class ShotgunCasing extends CasingBase {
  protected readonly key = 'spent-casing-shotgun';

  protected draw(g: Phaser.GameObjects.Graphics): void {
    const { w, h } = this;
    const brassW = 3;
    const hullX = brassW;
    const hullW = w - brassW - 1;
    g.fillStyle(0x2a1810, 1);
    g.fillRect(0, 0, w, h);
    g.fillStyle(0xb88828, 1);
    g.fillRect(0, 0, brassW, h);
    g.fillStyle(0x6a4818, 1);
    g.fillRect(0, h - 1, brassW + 1, 1);
    g.fillStyle(0xecd070, 1);
    g.fillRect(1, 1, brassW - 1, 1);
    g.fillStyle(0x8a6020, 1);
    g.fillRect(brassW - 1, 0, 1, h);
    g.fillStyle(0xc01828, 1);
    g.fillRect(hullX, 0, hullW, h);
    g.fillStyle(0xe83040, 1);
    g.fillRect(hullX + 1, 1, hullW - 2, 1);
    g.fillStyle(0x901018, 1);
    g.fillRect(hullX, h - 1, hullW, 1);
    g.fillStyle(0x701018, 1);
    g.fillRect(w - 1, 0, 1, h);
    g.fillStyle(0xa01020, 1);
    g.fillRect(w - 2, 1, 1, 1);
    g.fillRect(w - 2, h - 2, 1, 1);
    g.fillStyle(0x580810, 1);
    g.fillRect(w - 2, 2, 1, h - 4);
  }
}
