export type Corpse = {
  lane: number;
  rx: number;
  flip: boolean;
  x: number;
  y: number;
  drawHeight?: number;
  w: number;
  h: number;
  look: number;
  /** Момент смерти по часам пехоты. */
  born: number;
  /** Граната не кладёт клетку трупа: на земле только лужа. */
  torn: boolean;
};

export function soleOf(corpse: Corpse): number {
  return corpse.y + corpse.h / 2;
}
