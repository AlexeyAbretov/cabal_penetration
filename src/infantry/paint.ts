import type Phaser from 'phaser';
import type { Cover } from '../cover';
import { pointHidden } from '../cover';
import { centerBox } from '../hit';
import type { InfantryLook } from '../infantrySheet';
import { palette } from '../palette';
import { turn } from './carve';
import { soleOf, type Corpse } from './corpse';
import { footOf, type Grunt } from './grunt';
import type { Limb } from './limb';
import { cellSize, lookOf, poseOf, readSheet, type SheetCache } from './sheet';

type Mark =
  | { y: number; grunt: Grunt }
  | { y: number; corpse: Corpse }
  | { y: number; limb: Limb };

export function drawBodies(
  gfx: Phaser.GameObjects.Graphics,
  units: readonly Grunt[],
  corpses: readonly Corpse[],
  limbs: readonly Limb[],
  covers: readonly Cover[],
  sheets: SheetCache,
): void {
  gfx.clear();
  const marks: Mark[] = [
    ...units.map((grunt) => ({ y: grunt.y, grunt })),
    ...corpses.map((corpse) => ({ y: corpse.y, corpse })),
    ...limbs.map((limb) => ({ y: limb.sortY, limb })),
  ];
  marks.sort((a, b) => a.y - b.y);
  for (const mark of marks) {
    if ('limb' in mark) {
      paintLimb(gfx, mark.limb, covers);
    } else if ('corpse' in mark) {
      puddle(gfx, mark.corpse, covers);
      if (mark.corpse.torn) {
        continue;
      }
      const sheet = readSheet(sheets, mark.corpse.look);
      if (sheet) {
        stampCorpse(gfx, sheet, mark.corpse, covers);
      } else {
        fallbackCorpse(gfx, mark.corpse, covers);
      }
    } else {
      const sheet = readSheet(sheets, mark.grunt.look);
      if (sheet) {
        stamp(gfx, sheet, mark.grunt, covers);
      } else {
        fallback(gfx, mark.grunt, covers);
      }
    }
  }
}

/**
 * Пиксели листа. Клетка ближнего объекта не рисуется: дом остаётся поверх
 * бойца.
 */
function stamp(
  gfx: Phaser.GameObjects.Graphics,
  sheet: ImageData,
  grunt: Grunt,
  covers: readonly Cover[],
): void {
  const pose = poseOf(grunt);
  const spec = lookOf(grunt.look);
  paint(
    gfx,
    sheet,
    spec,
    pose.frame,
    pose.flip,
    grunt.x,
    footOf(grunt),
    covers,
    grunt.drawHeight,
  );
}

function paint(
  gfx: Phaser.GameObjects.Graphics,
  sheet: ImageData,
  spec: InfantryLook,
  frame: number,
  flip: boolean,
  x: number,
  sole: number,
  covers: readonly Cover[],
  height?: number,
): void {
  const { w: fw, h: fh } = cellSize(spec, height);
  const foot = Math.round(sole);
  const left = Math.round(x - fw / 2);
  const top = foot - fh;
  const sheetW = sheet.width;
  for (let dy = 0; dy < fh; dy += 1) {
    const destY = top + dy;
    let runX = 0;
    let runW = 0;
    let runColor = 0;
    const flush = (): void => {
      if (runW <= 0) {
        return;
      }
      gfx.fillStyle(runColor, 1);
      gfx.fillRect(runX, destY, runW, 1);
      runW = 0;
    };
    for (let dx = 0; dx < fw; dx += 1) {
      const sx = Math.floor((dx * spec.frameWidth) / fw);
      const srcX = flip ? spec.frameWidth - 1 - sx : sx;
      const sy = Math.floor((dy * spec.frameHeight) / fh);
      const i = (sy * sheetW + frame * spec.frameWidth + srcX) * 4;
      if ((sheet.data[i + 3] ?? 0) < 16) {
        flush();
        continue;
      }
      if (pointHidden(left + dx + 0.5, destY + 0.5, foot, covers)) {
        flush();
        continue;
      }
      const color =
        ((sheet.data[i] ?? 0) << 16) |
        ((sheet.data[i + 1] ?? 0) << 8) |
        (sheet.data[i + 2] ?? 0);
      const px = left + dx;
      if (runW > 0 && color === runColor && px === runX + runW) {
        runW += 1;
      } else {
        flush();
        runX = px;
        runW = 1;
        runColor = color;
      }
    }
    flush();
  }
}

function fallback(
  gfx: Phaser.GameObjects.Graphics,
  grunt: Grunt,
  covers: readonly Cover[],
): void {
  const body = centerBox(grunt.x, grunt.y, grunt.w, grunt.h);
  if (pointHidden(grunt.x, grunt.y, footOf(grunt), covers)) {
    return;
  }
  gfx.fillStyle(palette.enemy, 1);
  gfx.fillRect(body.left, body.top, grunt.w, grunt.h);
}

function stampCorpse(
  gfx: Phaser.GameObjects.Graphics,
  sheet: ImageData,
  corpse: Corpse,
  covers: readonly Cover[],
): void {
  const spec = lookOf(corpse.look);
  paint(
    gfx,
    sheet,
    spec,
    spec.dead,
    corpse.flip,
    corpse.x,
    soleOf(corpse),
    covers,
    corpse.drawHeight,
  );
}

function fallbackCorpse(
  gfx: Phaser.GameObjects.Graphics,
  corpse: Corpse,
  covers: readonly Cover[],
): void {
  const foot = soleOf(corpse);
  const dh = Math.max(2, Math.round(corpse.h * 0.28));
  const dw = Math.max(4, Math.round(corpse.w * 0.9));
  const left = Math.round(corpse.x - dw / 2);
  const top = foot - dh;
  if (pointHidden(corpse.x, top + dh / 2, foot, covers)) {
    return;
  }
  gfx.fillStyle(palette.enemyShade, 1);
  gfx.fillRect(left, top, dw, dh);
}

/** Лужа на земле. Дальний дом закрывает её так же, как тело. */
function puddle(
  gfx: Phaser.GameObjects.Graphics,
  corpse: Corpse,
  covers: readonly Cover[],
): void {
  const spec = lookOf(corpse.look);
  const dh = spec.frameHeight;
  const dw = spec.frameWidth;
  const foot = soleOf(corpse);
  const cx = Math.round(corpse.x);
  const cy = foot - Math.max(1, Math.round(dh * 0.12));
  const scale = corpse.torn ? 1.45 : 1;
  ellipse(
    gfx,
    cx,
    cy,
    Math.max(3, Math.round(dw * 0.48 * scale)),
    Math.max(2, Math.round(dh * 0.16 * scale)),
    palette.bloodDeep,
    foot,
    covers,
  );
  ellipse(
    gfx,
    cx,
    cy,
    Math.max(2, Math.round(dw * 0.3 * scale)),
    Math.max(1, Math.round(dh * 0.09 * scale)),
    palette.blood,
    foot,
    covers,
  );
  if (!corpse.torn) {
    return;
  }
  ellipse(
    gfx,
    cx - Math.round(dw * 0.28),
    cy + 1,
    Math.max(2, Math.round(dw * 0.16)),
    Math.max(1, Math.round(dh * 0.08)),
    palette.blood,
    foot,
    covers,
  );
  ellipse(
    gfx,
    cx + Math.round(dw * 0.32),
    cy,
    Math.max(2, Math.round(dw * 0.14)),
    Math.max(1, Math.round(dh * 0.07)),
    palette.bloodDeep,
    foot,
    covers,
  );
}

function ellipse(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: number,
  foot: number,
  covers: readonly Cover[],
): void {
  gfx.fillStyle(color, 1);
  for (let dy = -ry; dy <= ry; dy += 1) {
    const span = 1 - (dy * dy) / (ry * ry);
    if (span <= 0) {
      continue;
    }
    const half = Math.round(rx * Math.sqrt(span));
    const y = cy + dy;
    let runX = 0;
    let runW = 0;
    const flush = (): void => {
      if (runW <= 0) {
        return;
      }
      gfx.fillRect(runX, y, runW, 1);
      runW = 0;
    };
    for (let dx = -half; dx <= half; dx += 1) {
      const x = cx + dx;
      if (pointHidden(x + 0.5, y + 0.5, foot, covers)) {
        flush();
        continue;
      }
      if (runW > 0) {
        runW += 1;
      } else {
        runX = x;
        runW = 1;
      }
    }
    flush();
  }
}

function paintLimb(
  gfx: Phaser.GameObjects.Graphics,
  limb: Limb,
  covers: readonly Cover[],
): void {
  const alpha = limb.blood
    ? Math.max(0, limb.life / limb.max)
    : limb.life < 400
      ? Math.max(0, limb.life / 400)
      : 1;
  if (alpha <= 0) {
    return;
  }
  const rows = new Map<number, { x: number; color: number }[]>();
  for (const p of limb.pixels) {
    const spun = turn(p.dx, p.dy, limb.quarter);
    const x = Math.round(limb.x + spun.x);
    const y = Math.round(limb.y + spun.y);
    if (pointHidden(x + 0.5, y + 0.5, limb.foot, covers)) {
      continue;
    }
    const row = rows.get(y);
    const dot = { x, color: p.color };
    if (row) {
      row.push(dot);
    } else {
      rows.set(y, [dot]);
    }
  }
  for (const [y, row] of rows) {
    row.sort((a, b) => a.x - b.x);
    let runX = 0;
    let runW = 0;
    let runColor = 0;
    const flush = (): void => {
      if (runW <= 0) {
        return;
      }
      gfx.fillStyle(runColor, alpha);
      gfx.fillRect(runX, y, runW, 1);
      runW = 0;
    };
    for (const px of row) {
      if (runW > 0 && px.color === runColor && px.x === runX + runW) {
        runW += 1;
      } else {
        flush();
        runX = px.x;
        runW = 1;
        runColor = px.color;
      }
    }
    flush();
  }
}
