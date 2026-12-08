import Phaser from 'phaser';
import { fence } from './constants';
import type { FenceKind, FenceMark } from './types';

/**
 * Секция заграждения. Целый блок и ролик разрушения лежат отдельно:
 * у камня кадры в animate, у остальных в animation.
 * Камень, ржавчина, кирпич, квадрат, бетон и насыпь — 96×48.
 * Ящик 1-4 — 64×48. У бетона кладка узкая: две трубы в середине кадра.
 * Прозрачный фон. Ролик играется один раз.
 * После него на той же ширине остаётся куча: два рисунка,
 * соседние секции чередуют их.
 * Пути буквальные: сборка одного HTML ищет строку в кавычках
 * и подменяет её на data:.
 * Длина frames — fence.frames, длина ruins — ruinVariants.
 */
const sheets = {
  stone: {
    idle: 'assets/fence/stone/fence-stone.png',
    frames: [
      'assets/fence/stone/animate/frame_000.png',
      'assets/fence/stone/animate/frame_001.png',
      'assets/fence/stone/animate/frame_002.png',
      'assets/fence/stone/animate/frame_003.png',
      'assets/fence/stone/animate/frame_004.png',
      'assets/fence/stone/animate/frame_005.png',
      'assets/fence/stone/animate/frame_006.png',
      'assets/fence/stone/animate/frame_007.png',
      'assets/fence/stone/animate/frame_008.png',
    ],
    ruins: [
      'assets/fence/stone/ruin_000.png',
      'assets/fence/stone/ruin_001.png',
    ],
  },
  rust: {
    idle: 'assets/fence/rust/fence-rust.png',
    frames: [
      'assets/fence/rust/animation/frame_000.png',
      'assets/fence/rust/animation/frame_001.png',
      'assets/fence/rust/animation/frame_002.png',
      'assets/fence/rust/animation/frame_003.png',
      'assets/fence/rust/animation/frame_004.png',
      'assets/fence/rust/animation/frame_005.png',
      'assets/fence/rust/animation/frame_006.png',
      'assets/fence/rust/animation/frame_007.png',
      'assets/fence/rust/animation/frame_008.png',
    ],
    ruins: ['assets/fence/rust/ruin_000.png', 'assets/fence/rust/ruin_001.png'],
  },
  brick: {
    idle: 'assets/fence/brick/fence-brick.png',
    frames: [
      'assets/fence/brick/animation/frame_000.png',
      'assets/fence/brick/animation/frame_001.png',
      'assets/fence/brick/animation/frame_002.png',
      'assets/fence/brick/animation/frame_003.png',
      'assets/fence/brick/animation/frame_004.png',
      'assets/fence/brick/animation/frame_005.png',
      'assets/fence/brick/animation/frame_006.png',
      'assets/fence/brick/animation/frame_007.png',
      'assets/fence/brick/animation/frame_008.png',
    ],
    ruins: [
      'assets/fence/brick/ruin_000.png',
      'assets/fence/brick/ruin_001.png',
    ],
  },
  square: {
    idle: 'assets/fence/square/fence-square.png',
    frames: [
      'assets/fence/square/animation/frame_000.png',
      'assets/fence/square/animation/frame_001.png',
      'assets/fence/square/animation/frame_002.png',
      'assets/fence/square/animation/frame_003.png',
      'assets/fence/square/animation/frame_004.png',
      'assets/fence/square/animation/frame_005.png',
      'assets/fence/square/animation/frame_006.png',
      'assets/fence/square/animation/frame_007.png',
      'assets/fence/square/animation/frame_008.png',
    ],
    ruins: [
      'assets/fence/square/ruin_000.png',
      'assets/fence/square/ruin_001.png',
    ],
  },
  wooden: {
    idle: 'assets/fence/wooden/fence-wooden.png',
    frames: [
      'assets/fence/wooden/animation/frame_000.png',
      'assets/fence/wooden/animation/frame_001.png',
      'assets/fence/wooden/animation/frame_002.png',
      'assets/fence/wooden/animation/frame_003.png',
      'assets/fence/wooden/animation/frame_004.png',
      'assets/fence/wooden/animation/frame_005.png',
      'assets/fence/wooden/animation/frame_006.png',
      'assets/fence/wooden/animation/frame_007.png',
      'assets/fence/wooden/animation/frame_008.png',
    ],
    ruins: [
      'assets/fence/wooden/ruin_000.png',
      'assets/fence/wooden/ruin_001.png',
    ],
  },
  concrete: {
    idle: 'assets/fence/concrete/fence-concrete.png',
    frames: [
      'assets/fence/concrete/animation/frame_000.png',
      'assets/fence/concrete/animation/frame_001.png',
      'assets/fence/concrete/animation/frame_002.png',
      'assets/fence/concrete/animation/frame_003.png',
      'assets/fence/concrete/animation/frame_004.png',
      'assets/fence/concrete/animation/frame_005.png',
      'assets/fence/concrete/animation/frame_006.png',
      'assets/fence/concrete/animation/frame_007.png',
      'assets/fence/concrete/animation/frame_008.png',
    ],
    ruins: [
      'assets/fence/concrete/ruin_000.png',
      'assets/fence/concrete/ruin_001.png',
    ],
  },
  berm: {
    idle: 'assets/fence/berm/fence-berm.png',
    frames: [
      'assets/fence/berm/animation/frame_000.png',
      'assets/fence/berm/animation/frame_001.png',
      'assets/fence/berm/animation/frame_002.png',
      'assets/fence/berm/animation/frame_003.png',
      'assets/fence/berm/animation/frame_004.png',
      'assets/fence/berm/animation/frame_005.png',
      'assets/fence/berm/animation/frame_006.png',
      'assets/fence/berm/animation/frame_007.png',
      'assets/fence/berm/animation/frame_008.png',
    ],
    ruins: ['assets/fence/berm/ruin_000.png', 'assets/fence/berm/ruin_001.png'],
  },
} as const;

/** Две раскладки кучи, чтобы длинный забор не повторял один штамп. */
export const ruinVariants = 2;

/**
 * Непрозрачная кладка внутри своего кадра.
 * Поля кадра в стык не входят: секция на экране от этого не растёт.
 * У ящика свой кадр 64×48.
 */
const ink = {
  stone: { x: 22, y: 12, w: 53, h: 26 },
  rust: { x: 14, y: 11, w: 68, h: 34 },
  brick: { x: 22, y: 9, w: 52, h: 30 },
  square: { x: 28, y: 14, w: 42, h: 24 },
  wooden: { x: 14, y: 3, w: 36, h: 44 },
  concrete: { x: 33, y: 11, w: 28, h: 31 },
  berm: { x: 13, y: 20, w: 70, h: 22 },
} as const;

const wide = { width: fence.width, height: fence.height } as const;

/** Исходный кадр листа. Масштаб секции считается от своего кадра. */
const frame = {
  stone: wide,
  rust: wide,
  brick: wide,
  square: wide,
  wooden: { width: 64, height: fence.height },
  concrete: wide,
  berm: wide,
} as const;

export function fenceFrame(kind: FenceKind): {
  width: number;
  height: number;
} {
  return frame[kind];
}

export function fenceInk(kind: FenceKind): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  return ink[kind];
}

export function fenceIdleKey(kind: FenceKind): string {
  return `fence-${kind}`;
}

export function fenceFrameKey(kind: FenceKind, index: number): string {
  return `fence-${kind}-${index}`;
}

export function fenceBreakKey(kind: FenceKind): string {
  return `fence-${kind}-break`;
}

export function fenceRuinKey(kind: FenceKind, variant: number): string {
  return `fence-${kind}-ruin-${variant}`;
}

/**
 * Грузит виды, которые стоят на этой картинке.
 * Повторный заход файлы не качает.
 */
export function loadFenceSheets(
  scene: Phaser.Scene,
  kinds: readonly FenceKind[],
): void {
  for (const kind of kinds) {
    const sheet = sheets[kind];
    const idle = fenceIdleKey(kind);
    if (!scene.textures.exists(idle)) {
      scene.load.image(idle, sheet.idle);
    }
    for (let index = 0; index < fence.frames; index += 1) {
      const key = fenceFrameKey(kind, index);
      if (!scene.textures.exists(key)) {
        scene.load.image(key, sheet.frames[index]);
      }
    }
    for (let index = 0; index < ruinVariants; index += 1) {
      const key = fenceRuinKey(kind, index);
      if (!scene.textures.exists(key)) {
        scene.load.image(key, sheet.ruins[index]);
      }
    }
  }
}

export function fenceKinds(marks: readonly FenceMark[]): FenceKind[] {
  return [...new Set(marks.map((mark) => mark.kind))];
}

export function registerFenceAnims(
  scene: Phaser.Scene,
  kinds: readonly FenceKind[],
): void {
  for (const kind of kinds) {
    const key = fenceBreakKey(kind);
    if (scene.anims.exists(key)) {
      continue;
    }
    scene.anims.create({
      key,
      frames: Array.from({ length: fence.frames }, (_, index) => ({
        key: fenceFrameKey(kind, index),
      })),
      frameRate: fence.frameRate,
      repeat: 0,
    });
  }
}
