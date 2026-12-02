import { palette } from '../../../constants';
import { disc, Pix } from '../../../scenes/play/pix';

/**
 * Дальний ангар. Плоская синяя крыша: тёмное полотно и светлая кромка.
 * Стена синяя.
 */
export function steelHangar(
  pix: Pix,
  cx: number,
  ground: number,
  width: number,
  height: number,
): void {
  if (width < 6 || height < 5) {
    return;
  }
  const left = cx - Math.floor(width / 2);
  const roofH = Math.max(2, Math.round(height * 0.3));
  const top = ground - height;
  pix.fill(left, top, width, roofH, palette.steelDark);
  pix.fill(left, top, width, 1, palette.steelLite);
  pix.fill(left, top + roofH, width, height - roofH, palette.steel);
  const doorW = Math.max(3, Math.round(width * 0.3));
  const doorH = Math.max(2, height - roofH - 1);
  pix.fill(
    cx - Math.floor(doorW / 2),
    ground - doorH,
    doorW,
    doorH,
    palette.steelDark,
  );
}

/** Блюдце на крыше правого ангара. */
export function hangarDome(
  pix: Pix,
  cx: number,
  ground: number,
  height: number,
  s: number,
): void {
  disc(pix, cx + 8 * s, ground - height, 4 * s, 3 * s, palette.steelLite);
}

/**
 * Один масштаб на 1-2 и 1-3.
 * Просвет между левой парой тогда одинаковый.
 */
export function airbaseScale(skyH: number): number {
  return Math.max(1, Math.round(skyH / 170));
}

/**
 * Три ангара, блюдце и вышка.
 * Доли ширины те же, что у дальнего аэродрома 1-2.
 */
export function paintSteelAirbase(pix: Pix, ground: number, s: number): void {
  const w = pix.w;
  steelHangar(pix, Math.round(w * 0.36), ground, 22 * s, 9 * s);
  steelHangar(pix, Math.round(w * 0.43), ground, 32 * s, 12 * s);
  const right = Math.round(w * 0.66);
  steelHangar(pix, right, ground, 48 * s, 13 * s);
  hangarDome(pix, right, ground, 13 * s, s);
  controlTower(pix, Math.round(w * 0.55), ground, s);
}

/** Вышка: кремовая шахта, синяя кабина со стеклом, антенна. */
export function controlTower(
  pix: Pix,
  cx: number,
  ground: number,
  s: number,
): void {
  const baseW = 9 * s;
  const baseH = 3 * s;
  const shaftW = 5 * s;
  const shaftH = 20 * s;
  const cabinW = 13 * s;
  const cabinH = 7 * s;
  pix.fill(
    cx - Math.floor(baseW / 2),
    ground - baseH,
    baseW,
    baseH,
    palette.creamDark,
  );
  const shaftTop = ground - baseH - shaftH;
  pix.fill(
    cx - Math.floor(shaftW / 2),
    shaftTop,
    shaftW,
    shaftH,
    palette.cream,
  );
  pix.fill(cx - Math.floor(shaftW / 2), shaftTop, s, shaftH, palette.creamLite);
  const cabinTop = shaftTop - cabinH;
  pix.fill(
    cx - Math.floor(cabinW / 2),
    cabinTop,
    cabinW,
    cabinH,
    palette.steel,
  );
  pix.fill(cx - Math.floor(cabinW / 2), cabinTop, cabinW, s, palette.steelDark);
  pix.fill(
    cx - Math.floor(cabinW / 2) + s,
    cabinTop + 2 * s,
    cabinW - 2 * s,
    2 * s,
    palette.glassLite,
  );
  pix.fill(cx, cabinTop - 7 * s, s, 7 * s, palette.ironLite);
  pix.fill(cx - 2 * s, cabinTop - 5 * s, 5 * s, s, palette.iron);
}
