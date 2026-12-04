import { route } from './campaign/route';
import { gameRuntime } from './runtime';

export type LevelSlot = { level: number; picture: number };

/** Подпись картинки из маршрута, для строки ?picture=. */
export function pictureIdAt(level: number, picture: number): string {
  return route[level]?.pictures[picture]?.id ?? `${level + 1}-${picture + 1}`;
}

/** Индексы по id вроде 1-2. */
export function slotByPictureId(id: string): LevelSlot | null {
  const key = id.trim();
  for (let level = 0; level < route.length; level += 1) {
    const row = route[level];
    if (!row) {
      continue;
    }
    for (let picture = 0; picture < row.pictures.length; picture += 1) {
      if (row.pictures[picture]!.id === key) {
        return { level, picture };
      }
    }
  }
  return null;
}

/**
 * ?picture=1-2 — id картинки.
 * ?level=0&picture=1 — индексы, если picture не похож на id.
 */
export function readLevelSearch(): LevelSlot | null {
  if (!gameRuntime().isRange) {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('picture');
  if (raw === null) {
    return null;
  }
  if (/^\d+-\d+$/.test(raw.trim())) {
    return slotByPictureId(raw);
  }
  const levelRaw = params.get('level');
  if (levelRaw === null) {
    return null;
  }
  const level = Number(levelRaw);
  const picture = Number(raw);
  if (
    !Number.isInteger(level) ||
    !Number.isInteger(picture) ||
    level < 0 ||
    level >= route.length
  ) {
    return null;
  }
  const pics = route[level]?.pictures.length ?? 0;
  if (picture < 0 || picture >= pics) {
    return null;
  }
  return { level, picture };
}

/**
 * Держит адрес в одной картинке с боем на полигоне.
 * replaceState, без записи в историю. В обычном режиме адрес не трогает.
 */
export function writeLevelSearch(level: number, picture: number): void {
  if (!gameRuntime().isRange) {
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.set('picture', pictureIdAt(level, picture));
  const target = `${url.pathname}${url.search}${url.hash}`;
  const here =
    `${window.location.pathname}${window.location.search}` +
    `${window.location.hash}`;
  if (target === here) {
    return;
  }
  history.replaceState(history.state, '', target);
}
