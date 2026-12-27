export type Phase = 'run' | 'hold' | 'aim' | 'burst' | 'recover';

export type Grunt = {
  alive: boolean;
  hp: number;
  score: number;
  lane: number;
  heading: -1 | 1;
  sx: number;
  tx: number;
  moveT: number;
  runMs: number;
  /** Контрольная перебежка между двумя заданными точками, без замедления. */
  patrol?: boolean;
  phase: Phase;
  wait: number;
  anim: number;
  /** Какой лист: новый или прежний. Труп хранит тот же номер. */
  look: number;
  /** Сухой песок: левый и правый предел бега, доли ширины поля. */
  marchL: number;
  marchR: number;
  x: number;
  y: number;
  drawHeight?: number;
  w: number;
  h: number;
};

export function footOf(grunt: Grunt): number {
  return grunt.y + grunt.h / 2;
}

export function runX(grunt: Grunt): number {
  const t = grunt.moveT;
  const u = grunt.patrol ? t : 1 - (1 - t) * (1 - t);
  return grunt.sx + (grunt.tx - grunt.sx) * u;
}
