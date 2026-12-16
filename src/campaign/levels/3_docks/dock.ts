import type { Ground, GroundTone } from '../../../ground';
import { lerpColor, hash, Pix, stamp } from '../../../gfx/pix';
import { fieldScale, fitScale, type Rect } from '../../../layout';
import { palette } from '../../../palette';

/**
 * Земля дока. Бетон от рамки до горизонта, как площадка 1-4.
 * Выше горизонта только голубое небо.
 * ocean — высота полосы океана у горизонта, пиксели опорного поля.
 * 0 оставляет 3-1: воды нет. На высоком окне лишняя высота — бетон впереди.
 * grenadeSplash false — граната на воде рвётся как на суше, фонтана нет.
 */

export function dockGround(ocean = 0, grenadeSplash = true): Ground {
  const ground: Ground = {
    backdrop: (width, skyH, fieldH) =>
      paintBackdrop(width, skyH, fieldH, ocean),
    track: paintTrack,
    at: (x, y, field, track) => groundAt(x, y, field, track, ocean),
    rails: () => ({ left: [], right: [], fit: 1 }),
  };
  if (ocean > 0) {
    ground.water = (x, y, field, track) => waterAt(x, y, field, track, ocean);
    ground.waterScale = (x, y, field, track) =>
      splashScale(x, y, field, track, ocean);
    if (!grenadeSplash) {
      ground.grenadeSplash = false;
    }
  }
  return ground;
}

function paintBackdrop(
  w: number,
  skyH: number,
  fieldH: number,
  ocean: number,
): Pix {
  const pix = new Pix(w, Math.max(1, skyH + fieldH));
  if (skyH > 0) {
    stamp(pix, paintSky(w, skyH), 0, 0);
  }
  if (fieldH > 0) {
    stamp(pix, paintField(w, fieldH, ocean), 0, skyH);
  }
  return pix;
}

function paintTrack(w: number, h: number, fieldH: number): Pix {
  return paintConcrete(w, h, fieldH);
}

/** Голубое небо. Без облаков, гор и построек. */
function paintSky(w: number, h: number): Pix {
  const pix = new Pix(w, h);
  const band = 4;
  for (let y = 0; y < h; y += 1) {
    const t = (Math.floor(y / band) * band) / Math.max(1, h);
    const color = lerpColor(palette.skyDeep, palette.skyLite, t);
    pix.fill(0, y, w, 1, color);
  }
  return pix;
}

/** Поле: полоса океана у горизонта, дальше тот же бетон. */
function paintField(w: number, h: number, ocean: number): Pix {
  const rows = bandRows(w, h, ocean);
  if (rows <= 0) {
    return paintConcrete(w, h, 0);
  }
  const pix = new Pix(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      pix.px(x, y, fieldTone(x, y, rows));
    }
  }
  return pix;
}

/** Бетон. y0 — строка поля: дорожка продолжает ту же крошку. */
function paintConcrete(w: number, h: number, y0: number): Pix {
  const pix = new Pix(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      pix.px(x, y, concreteTone(x, y0 + y));
    }
  }
  return pix;
}

/**
 * Светлый бетон площадки 1-4.
 * Крапинки, как у газона: без швов плит.
 */
function concreteTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 53 === 0) {
    return palette.stone;
  }
  if (n % 37 === 0) {
    return palette.pebble;
  }
  if (n % 29 === 0) {
    return palette.cream;
  }
  if (n % 17 === 0) {
    return palette.stoneLite;
  }
  return palette.ironLite;
}

/**
 * Прямой срез причала. Последняя строка — тёмная кромка.
 * Над ней две строки пены, выше глубь. Верхняя строка темнее неба.
 */
function fieldTone(x: number, y: number, rows: number): number {
  if (y >= rows) {
    return concreteTone(x, y);
  }
  if (y === rows - 1) {
    return palette.stoneBand;
  }
  if (y >= rows - 3) {
    return foamTone(x, y);
  }
  if (y === 0) {
    return palette.seaDeep;
  }
  return oceanTone(x, y);
}

/** Глубь. Тот же шаг клетки, что море пляжа. */
function oceanTone(x: number, y: number): number {
  const block = ((x >> 1) ^ (y >> 1)) & 1;
  if (hash(x, y) % 19 === 0) {
    return palette.seaLite;
  }
  return block ? palette.sea : palette.seaDeep;
}

function foamTone(x: number, y: number): number {
  const n = hash(x, y);
  if (n % 5 === 0) {
    return palette.creamLite;
  }
  if (n % 2 === 0) {
    return palette.seaLite;
  }
  return palette.sea;
}

/** Вода и пена. Кромка причала уже суша. */
function openWater(y: number, rows: number): boolean {
  return rows > 0 && y >= 0 && y < rows - 1;
}

/**
 * Высота полосы в пикселях этого поля.
 * Малое окно сжимает её, высокое не растягивает.
 */
function bandRows(w: number, fieldH: number, ocean: number): number {
  if (ocean <= 0 || fieldH < 1) {
    return 0;
  }
  const fit = fitScale({ x: 0, y: 0, width: w, height: fieldH });
  const rows = Math.round(ocean * fit);
  return Math.min(fieldH, Math.max(4, rows));
}

function groundAt(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
  ocean: number,
): GroundTone {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (yi >= track.y) {
    const gy = field.height + (yi - track.y);
    return { tone: concreteTone(xi - track.x, gy), dirt: true };
  }
  const gy = yi - field.y;
  if (gy < 0) {
    return { tone: palette.sky, dirt: false };
  }
  const rows = bandRows(field.width, field.height, ocean);
  const lx = xi - field.x;
  return {
    tone: fieldTone(lx, gy, rows),
    dirt: !openWater(gy, rows),
  };
}

function waterAt(
  _x: number,
  y: number,
  field: Rect,
  track: Rect,
  ocean: number,
): boolean {
  const gy = rowOnField(y, field, track);
  if (gy === null) {
    return false;
  }
  const rows = bandRows(field.width, field.height, ocean);
  return openWater(gy, rows);
}

/** Фонтан на дальней воде мельче, как море у горизонта на пляже. */
function splashScale(
  x: number,
  y: number,
  field: Rect,
  track: Rect,
  ocean: number,
): number {
  if (!waterAt(x, y, field, track, ocean)) {
    return 1;
  }
  return fieldScale(y, field) * fitScale(field);
}

function rowOnField(y: number, field: Rect, track: Rect): number | null {
  const yi = Math.floor(y);
  if (yi >= track.y) {
    return null;
  }
  const gy = yi - field.y;
  if (gy < 0) {
    return null;
  }
  return gy;
}
