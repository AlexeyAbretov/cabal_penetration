import type Phaser from 'phaser';

/** Округляем опору и размер в буфере, не в клетках боя. */
function axis(
  at: number,
  anchor: number,
  frame: number,
  scale: number,
  zoom: number,
  scroll: number,
  origin: number,
) {
  const size = Math.round(frame * scale * zoom);
  const offset = origin - (scroll + origin) * zoom;
  // Первый пиксель, центр которого лежит за границей исходной клетки.
  const edge = (src: number) => Math.ceil((src * size) / frame - 0.5);
  const start = Math.round(at * zoom + offset) - edge(anchor);
  const world = (pixel: number) => (start + pixel - offset) / zoom;
  return {
    size,
    step: 1 / zoom,
    world,
    pixel: (pos: number) => Math.floor(pos * zoom + offset) - start,
    // Центр пикселя буфера выбирает цвет и маску из одного места PNG.
    source: (pixel: number) => Math.floor(((pixel + 0.5) * frame) / size),
    edge: (src: number) => world(edge(src)),
  };
}

/** Камера Г+ без поворота. После resize плотности осей могут различаться. */
export function armorRaster(
  camera: Phaser.Cameras.Scene2D.Camera,
  x: number,
  y: number,
  frame: number,
  sole: number,
  scale: number,
) {
  const { width, height, originX, originY, zoomX, zoomY, scrollX, scrollY } =
    camera;
  return {
    x: axis(x, frame / 2, frame, scale, zoomX, scrollX, width * originX),
    y: axis(y, sole, frame, scale, zoomY, scrollY, height * originY),
  };
}

export type ArmorRaster = ReturnType<typeof armorRaster>;
