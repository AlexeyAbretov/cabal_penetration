/**
 * Кадры водолаза: стойка и ролики бега, выстрела, смерти.
 * Путь буквальный: сборка одного HTML ищет строку в кавычках.
 * Длина роликов совпадает с clip() в vite.singlefile.config.ts:
 * бег 6, выстрел 5, смерть 7.
 */
const clips = {
  run: [
    'assets/enemies/diver/running/frame_000.png',
    'assets/enemies/diver/running/frame_001.png',
    'assets/enemies/diver/running/frame_002.png',
    'assets/enemies/diver/running/frame_003.png',
    'assets/enemies/diver/running/frame_004.png',
    'assets/enemies/diver/running/frame_005.png',
  ],
  shoot: [
    'assets/enemies/diver/shooting/frame_000.png',
    'assets/enemies/diver/shooting/frame_001.png',
    'assets/enemies/diver/shooting/frame_002.png',
    'assets/enemies/diver/shooting/frame_003.png',
    'assets/enemies/diver/shooting/frame_004.png',
  ],
  dead: [
    'assets/enemies/diver/dead/frame_000.png',
    'assets/enemies/diver/dead/frame_001.png',
    'assets/enemies/diver/dead/frame_002.png',
    'assets/enemies/diver/dead/frame_003.png',
    'assets/enemies/diver/dead/frame_004.png',
    'assets/enemies/diver/dead/frame_005.png',
    'assets/enemies/diver/dead/frame_006.png',
  ],
} as const;

export type DiverClip = keyof typeof clips;

export const diverClipCount: Record<DiverClip, number> = {
  run: clips.run.length,
  shoot: clips.shoot.length,
  dead: clips.dead.length,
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
    url: clipUrl(pose, index),
  };
}

function clipUrl(pose: DiverClip, index: number): string {
  if (pose === 'run') {
    return clips.run[index];
  }
  if (pose === 'shoot') {
    return clips.shoot[index];
  }
  return clips.dead[index];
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
