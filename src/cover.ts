import Phaser from 'phaser';
import { rectsOverlap, type HitBox } from './hit';

/**
 * Объект сцены, который закрывает того, кто дальше от камеры. sole — ближний
 * низ на экране.
 */
export type Cover = {
  box: HitBox;
  sole: number;
  /** Плотный пиксель внутри box. Пустая клетка пехоту не закрывает. */
  opaque?: (x: number, y: number) => boolean;
  /**
   * Низ именно этой точки. 0 — пустая клетка. Дальний пиксель ближнего бойца не
   * режет.
   */
  soleAt?: (x: number, y: number) => number;
};

/** Плотный декор закрывает эту точку. */
export function coverSolidAt(
  x: number,
  y: number,
  covers: readonly Cover[],
): boolean {
  for (const cover of covers) {
    const box = cover.box;
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) {
      continue;
    }
    if (cover.opaque && !cover.opaque(x, y)) {
      continue;
    }
    return true;
  }
  return false;
}

/** Ударный лик на поле: ближайшее к камере тело в точке. */
export function faceSolidAt(
  x: number,
  y: number,
  faces: readonly ShotFace[],
): boolean {
  const live = faces.filter(
    (face) =>
      x >= face.box.left &&
      x <= face.box.right &&
      y >= face.box.top &&
      y <= face.box.bottom,
  );
  for (const face of live) {
    if (open(x, y, face, live)) {
      return true;
    }
  }
  return false;
}

/** Точка на теле дальше этого низа закрыта ближним объектом. */
export function pointHidden(
  x: number,
  y: number,
  foot: number,
  covers: readonly Cover[],
): boolean {
  for (const cover of covers) {
    if (cover.sole <= foot + 2) {
      continue;
    }
    const box = cover.box;
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) {
      continue;
    }
    if (cover.soleAt && cover.soleAt(x, y) <= foot + 2) {
      continue;
    }
    if (cover.opaque && !cover.opaque(x, y)) {
      continue;
    }
    return true;
  }
  return false;
}

/**
 * В пересечении тела и креста есть точка, которую ближний декор не
 * закрывает.
 */
export function shotReaches(
  enemy: HitBox,
  shot: HitBox,
  foot: number,
  covers: readonly Cover[],
): boolean {
  const left = Math.max(enemy.left, shot.left);
  const right = Math.min(enemy.right, shot.right);
  const top = Math.max(enemy.top, shot.top);
  const bottom = Math.min(enemy.bottom, shot.bottom);
  if (left > right || top > bottom) {
    return false;
  }
  const samples: readonly [number, number][] = [
    [(left + right) / 2, (top + bottom) / 2],
    [left, top],
    [right, top],
    [left, bottom],
    [right, bottom],
  ];
  for (const [x, y] of samples) {
    if (!pointHidden(x, y, foot, covers)) {
      return true;
    }
  }
  return false;
}

/**
 * Цель пули. depth и path — как объект нарисован: выше глубина ближе к
 * камере, при равной глубине больший путь нарисован позже. sort различает
 * фигуры одного холста: больше — ближе, её рисуют последней.
 */
export type ShotFace = {
  /** Проверить узкие просветы в пиксельной маске и на обычном поле. */
  pixelMask?: { stepX: number; stepY: number };
  box: HitBox;
  depth: number;
  path: readonly number[];
  sort: number;
  solid: (x: number, y: number) => boolean;
  wound: (x: number, y: number) => void;
};

type Ranked = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.Depth;

/** Глубина на сцене и путь по спискам контейнеров до этого объекта. */
export function paintRank(obj: Ranked): { depth: number; path: number[] } {
  const chain: Ranked[] = [];
  let node: Ranked | null = obj;
  while (node) {
    chain.push(node);
    node = node.parentContainer;
  }
  const top = chain[chain.length - 1];
  if (!top) {
    return { depth: 0, path: [0] };
  }
  const sceneList = top.scene?.children.list ?? [];
  const path = [Math.max(0, sceneList.indexOf(top))];
  for (let i = chain.length - 1; i > 0; i -= 1) {
    const parent = chain[i];
    const child = chain[i - 1];
    const siblings =
      parent instanceof Phaser.GameObjects.Container ? parent.list : [];
    path.push(child ? Math.max(0, siblings.indexOf(child)) : 0);
  }
  return { depth: top.depth, path };
}

export function shotFace(
  obj: Ranked,
  box: HitBox,
  solid: (x: number, y: number) => boolean,
  wound: (x: number, y: number) => void,
  sort = 0,
  depth?: number,
): ShotFace {
  const rank = paintRank(obj);
  return {
    box,
    depth: depth ?? rank.depth,
    path: rank.path,
    sort,
    solid,
    wound,
  };
}

/**
 * В центре креста бьёт только ближайшее лицо. Широкий крест пересекает
 * дальний фон, но пуля не ранит его сквозь танк и ближний декор.
 */
export function strikeFront(cross: HitBox, faces: readonly ShotFace[]): void {
  const live = faces.filter((face) => rectsOverlap(cross, face.box));
  const x = (cross.left + cross.right) / 2;
  const y = (cross.top + cross.bottom) / 2;
  let front: ShotFace | null = null;
  for (const face of live) {
    if (!open(x, y, face, live)) {
      continue;
    }
    if (!front || inFront(face, front)) {
      front = face;
    }
  }
  if (front) {
    front.wound(x, y);
  }
}

/**
 * Крест бьёт каждое лицо в пересечении, если там есть открытая точка.
 * Узкий и широкий ствол делят эту схему; ближний декор закрывает дальний
 * в той же клетке. strikeFront — только центр, для узких лучей вне игрока.
 */
export function strikeSpread(
  cross: HitBox,
  faces: readonly ShotFace[],
  pixelMask = false,
): void {
  const live = faces.filter((face) => rectsOverlap(cross, face.box));
  for (const face of live) {
    const hit = openPointIn(cross, face, live, pixelMask);
    if (hit) {
      face.wound(hit.x, hit.y);
    }
  }
}

function openPointIn(
  cross: HitBox,
  face: ShotFace,
  faces: readonly ShotFace[],
  pixelMask: boolean,
): { x: number; y: number } | null {
  const left = Math.max(cross.left, face.box.left);
  const right = Math.min(cross.right, face.box.right);
  const top = Math.max(cross.top, face.box.top);
  const bottom = Math.min(cross.bottom, face.box.bottom);
  if (left > right || top > bottom) {
    return null;
  }
  const midX = (left + right) / 2;
  const midY = (top + bottom) / 2;
  const samples: readonly [number, number][] = [
    [midX, midY],
    [left, top],
    [right, top],
    [left, bottom],
    [right, bottom],
    [midX, top],
    [midX, bottom],
    [left, midY],
    [right, midY],
  ];
  for (const [x, y] of samples) {
    if (open(x, y, face, faces)) {
      return { x, y };
    }
  }
  // Между девятью пробами может остаться один открытый пиксель.
  // У пехоты учитываем и часть пикселя на дробном краю креста.
  if (face.pixelMask) {
    const { stepX, stepY } = face.pixelMask;
    const x0 = Math.floor((left - face.box.left) / stepX);
    const y0 = Math.floor((top - face.box.top) / stepY);
    for (let row = y0; face.box.top + row * stepY <= bottom; row++) {
      const cy = face.box.top + (row + 0.5) * stepY;
      const y = Math.max(top, Math.min(cy, bottom));
      for (let col = x0; face.box.left + col * stepX <= right; col++) {
        const cx = face.box.left + (col + 0.5) * stepX;
        const x = Math.max(left, Math.min(cx, right));
        if (open(x, y, face, faces)) {
          return { x, y };
        }
      }
    }
  } else if (pixelMask) {
    for (let y = Math.floor(top) + 0.5; y <= bottom; y += 1) {
      for (let x = Math.floor(left) + 0.5; x <= right; x += 1) {
        if (x >= left && y >= top && open(x, y, face, faces)) {
          return { x, y };
        }
      }
    }
  }
  return null;
}

function open(
  x: number,
  y: number,
  face: ShotFace,
  faces: readonly ShotFace[],
): boolean {
  if (!face.solid(x, y)) {
    return false;
  }
  for (const other of faces) {
    if (other === face || !inFront(other, face)) {
      continue;
    }
    const box = other.box;
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) {
      continue;
    }
    if (other.solid(x, y)) {
      return false;
    }
  }
  return true;
}

/** other нарисован ближе, чем face. */
function inFront(other: ShotFace, face: ShotFace): boolean {
  if (other.depth !== face.depth) {
    return other.depth > face.depth;
  }
  const span = Math.max(other.path.length, face.path.length);
  for (let i = 0; i < span; i += 1) {
    const ahead = other.path[i] ?? -1;
    const back = face.path[i] ?? -1;
    if (ahead !== back) {
      return ahead > back;
    }
  }
  return other.sort > face.sort;
}
