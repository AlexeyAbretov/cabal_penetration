/** Настройки полигона. Живут в браузере, не в записи боя. */

export type RangeSettings = {
  /** Волна картинки на поле. */
  enemies: boolean;
  /** Попадание не снимает жизни. */
  immortal: boolean;
};

const storageKey = 'cabal-range-settings';

const defaults: RangeSettings = {
  enemies: true,
  immortal: true,
};

let cache: RangeSettings | null = null;

export function readRangeSettings(): RangeSettings {
  if (!cache) {
    cache = loadRangeSettings();
  }
  return { ...cache };
}

export function writeRangeSettings(next: RangeSettings): void {
  cache = {
    enemies: next.enemies,
    immortal: next.immortal,
  };
  try {
    localStorage.setItem(storageKey, JSON.stringify(cache));
  } catch {
    // Квота или закрытое хранилище. До закрытия вкладки
    // остаётся память.
  }
}

function loadRangeSettings(): RangeSettings {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      return { ...defaults };
    }
    const data = JSON.parse(raw) as Partial<RangeSettings>;
    return {
      enemies: flag(data.enemies, defaults.enemies),
      immortal: flag(data.immortal, defaults.immortal),
    };
  } catch {
    return { ...defaults };
  }
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}
