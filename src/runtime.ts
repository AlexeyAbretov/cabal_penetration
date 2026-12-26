import { readRangeSettings } from './rangeSettings';

/** Режим запуска: бой или полигон. */
export type RuntimeKind = 'battle' | 'range';

export class GameRuntime {
  readonly kind: RuntimeKind;

  constructor(kind: RuntimeKind) {
    this.kind = kind;
    if (this.isRange) {
      this.selectPicture(
        new URLSearchParams(window.location.search).get('picture'),
      );
    }
  }

  get isRange(): boolean {
    return this.kind === 'range';
  }

  /** Старую 1-1 можно открыть рядом с пробой через &frame=legacy. */
  projectedVillage = false;

  selectPicture(id: string | null): void {
    this.projectedVillage =
      this.isRange &&
      id === '1-1' &&
      new URLSearchParams(window.location.search).get('frame') !== 'legacy';
  }

  /** На полигоне волны нет, пока в настройках не включены враги. */
  get withoutEnemies(): boolean {
    return this.isRange && !readRangeSettings().enemies;
  }

  /** Запись вкладки. Полигон не смешивается с обычным боем. */
  get keepKey(): string {
    if (this.projectedVillage) {
      return 'cabal-keep-range-frame11';
    }
    return this.kind === 'range' ? 'cabal-keep-range' : 'cabal-keep';
  }

  /** Полигон сразу в бой, без экрана сложности. */
  get skipDifficultyMenu(): boolean {
    return this.kind === 'range';
  }

  /**
   * Сложность захода на полигоне. Экран выбора пропускается.
   * Множители идут в объекты и, если враги включены, в волну.
   */
  get defaultDifficulty(): string {
    return 'easy';
  }
}

let active = new GameRuntime('battle');

export function setRuntime(runtime: GameRuntime): void {
  active = runtime;
}

export function gameRuntime(): GameRuntime {
  return active;
}
