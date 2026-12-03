import { readRangeSettings } from './rangeSettings';

/** Режим запуска: бой или полигон. */
export type RuntimeKind = 'battle' | 'range';

export class GameRuntime {
  readonly kind: RuntimeKind;

  constructor(kind: RuntimeKind) {
    this.kind = kind;
  }

  get isRange(): boolean {
    return this.kind === 'range';
  }

  /** На полигоне волны нет, пока в настройках не включены враги. */
  get withoutEnemies(): boolean {
    return this.isRange && !readRangeSettings().enemies;
  }

  /** Запись вкладки. Полигон не смешивается с обычным боем. */
  get keepKey(): string {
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
