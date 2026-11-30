export type WeaponId = 'rifle' | 'rapid' | 'spread';

/** Числа ствола. Живут статическими свойствами его класса. */
export type GunFace = {
  readonly intervalMs: number;
  readonly muzzleFlashMs: number;
  readonly damage: number;
  readonly reach: number;
  readonly reachY: number;
  readonly gap: number;
  readonly mark: number;
  readonly holdMs: number;
  readonly clipKey: string;
  readonly clipUrl: string;
};

export type ShotMark = {
  damage: number;
  reach: number;
  reachY: number;
};

export type ShotFrame = {
  rolling: boolean;
  triggerDown: boolean;
  aimX: number;
  aimY: number;
  muzzlePoint: () => { x: number; y: number };
  gripPoint: () => { x: number; y: number };
  bodyCovers: (x: number, y: number) => boolean;
  onShot: (
    from: { x: number; y: number },
    at: { x: number; y: number },
    mark: ShotMark,
  ) => void;
};
