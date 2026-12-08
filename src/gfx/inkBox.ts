export type InkBox = { x: number; y: number; w: number; h: number };

export type ScaledInk = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** Прямоугольник чернил листа в размер нарисованного спрайта. */
export function inkRect(
  center: number,
  ground: number,
  displayW: number,
  displayH: number,
  sheetW: number,
  sheetH: number,
  box: InkBox,
): ScaledInk {
  const scaleX = displayW / sheetW;
  const scaleY = displayH / sheetH;
  return {
    left: center + (box.x - sheetW / 2) * scaleX,
    right: center + (box.x + box.w - sheetW / 2) * scaleX,
    top: ground - (sheetH - box.y) * scaleY,
    bottom: ground - (sheetH - box.y - box.h) * scaleY,
  };
}

export function inkLeft(box: InkBox, sheetW: number, scaleX: number): number {
  return (box.x - sheetW / 2) * scaleX;
}

export function inkRight(box: InkBox, sheetW: number, scaleX: number): number {
  return (box.x + box.w - sheetW / 2) * scaleX;
}
