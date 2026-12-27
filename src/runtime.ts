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
  motion11 = false;

  selectPicture(id: string | null): void {
    const params = this.isRange
      ? new URLSearchParams(window.location.search)
      : null;
    this.projectedVillage =
      this.isRange && id === '1-1' && params?.get('frame') !== 'legacy';
    this.motion11 = this.projectedVillage && params?.get('motion') === '1';
  }

  /** Постановка не меняет настройку врагов обычной волны. */
  get withoutEnemies(): boolean {
    return this.isRange && !this.motion11 && !readRangeSettings().enemies;
  }

  /** Постановка всегда начинается заново и не использует снимок вкладки. */
  get keepKey(): string | null {
    if (this.motion11) {
      return null;
    }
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
