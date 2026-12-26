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
