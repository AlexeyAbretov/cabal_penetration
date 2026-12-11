import type { Cover, ShotFace } from '../cover';
import type { FrameLayout } from '../layout';

/**
 * Полевой ломаемый объект: одна схема для пули, гранаты, укрытия и keep.
 * Забор у ног и враги сюда не входят.
 *
 * shields() — не копия faces(): обломок, который draw() ещё рисует, закрывает
 * пехоту так же, как целый (см. .cursor/rules/field-cover-shields.mdc).
 */
export type FieldBreakable = {
  step(delta: number): void;
  faces(amount: number): ShotFace[];
  shields(): Cover[];
  blast(x: number, y: number): void;
  note(): unknown;
  recall(data: unknown): void;
  layout(view: FrameLayout): void;
  draw?(): void;
};

type PlaceBind = {
  step(delta: number): void;
  faces(amount: number): ShotFace[];
  shields(): Cover[];
  blast(x: number, y: number): void;
  note(): unknown;
  recall(data: unknown): void;
  draw?(): void;
} & ({ place(view: FrameLayout): void } | { bind(view: FrameLayout): void });

function usesBind(
  host: PlaceBind,
): host is PlaceBind & { bind(view: FrameLayout): void } {
  return typeof (host as { bind?: unknown }).bind === 'function';
}

/** Контроллер с place или bind — единый layout для сцены. */
export function asFieldBreakable(host: PlaceBind): FieldBreakable {
  // У bind-классов часто есть private place(). «place» in host
  // тогда ловит его раньше bind, view не ставится — объекты пропадают.
  const layout = usesBind(host)
    ? (view: FrameLayout) => {
        host.bind(view);
      }
    : (view: FrameLayout) => {
        (host as PlaceBind & { place(view: FrameLayout): void }).place(view);
      };
  return {
    step: (delta) => {
      host.step(delta);
    },
    faces: (amount) => host.faces(amount),
    shields: () => host.shields(),
    blast: (x, y) => {
      host.blast(x, y);
    },
    note: () => host.note(),
    recall: (data) => {
      host.recall(data);
    },
    layout,
    draw: host.draw ? () => host.draw!() : undefined,
  };
}

export function breakableStep(
  systems: readonly FieldBreakable[],
  delta: number,
): void {
  for (const item of systems) {
    item.step(delta);
  }
}

export function breakableFaces(
  systems: readonly FieldBreakable[],
  amount: number,
): ShotFace[] {
  const out: ShotFace[] = [];
  for (const item of systems) {
    out.push(...item.faces(amount));
  }
  return out;
}

export function breakableShields(systems: readonly FieldBreakable[]): Cover[] {
  const out: Cover[] = [];
  for (const item of systems) {
    out.push(...item.shields());
  }
  return out;
}

export function breakableBlast(
  systems: readonly FieldBreakable[],
  x: number,
  y: number,
): void {
  for (const item of systems) {
    item.blast(x, y);
  }
}

export function breakableLayout(
  systems: readonly FieldBreakable[],
  view: FrameLayout,
): void {
  for (const item of systems) {
    item.layout(view);
  }
}

export function breakableDraw(systems: readonly FieldBreakable[]): void {
  for (const item of systems) {
    item.draw?.();
  }
}
