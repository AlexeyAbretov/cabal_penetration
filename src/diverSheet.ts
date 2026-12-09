const clipFolder = {
  run: 'running',
  shoot: 'shooting',
  dead: 'dead',
} as const;

export type DiverClip = keyof typeof clipFolder;

export const diverClipCount: Record<DiverClip, number> = {
  run: 6,
  shoot: 5,
  dead: 7,
};

export const diverStand = {
  key: 'diver-stand',
  url: 'assets/enemies/diver/diver.png',
} as const;

export function diverClip(
  pose: DiverClip,
  index: number,
): { key: string; url: string } {
  const n = index.toString().padStart(3, '0');
  return {
    key: `diver-${pose}-${n}`,
    url: `assets/enemies/diver/${clipFolder[pose]}/frame_${n}.png`,
  };
}

/** Все кадры водолаза. Грузятся, только если картинка его просит. */
export function diverAssets(): { key: string; url: string }[] {
  const list: { key: string; url: string }[] = [
    { key: diverStand.key, url: diverStand.url },
  ];
  const poses: DiverClip[] = ['run', 'shoot', 'dead'];
  for (const pose of poses) {
    const count = diverClipCount[pose];
    for (let index = 0; index < count; index += 1) {
      list.push(diverClip(pose, index));
    }
  }
  return list;
}
