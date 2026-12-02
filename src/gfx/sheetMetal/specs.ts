export type SheetMetalSpec = {
  sheetKey: string;
  sheetUrl: string;
  idPrefix: string;
  hp: number;
  score: number;
  /** Нижняя доля листа после слома. */
  remains: number;
  fireScale: number;
};

const SPECS = {
  generator: {
    sheetKey: 'generator',
    sheetUrl: 'assets/generator.png',
    idPrefix: 'generator',
    hp: 12,
    score: 1000,
    remains: 0.3,
    fireScale: 1.18,
  },
  forklift: {
    sheetKey: 'forklift',
    sheetUrl: 'assets/forklift.png',
    idPrefix: 'forklift',
    hp: 12,
    score: 1000,
    remains: 0.3,
    fireScale: 1.18,
  },
  cart: {
    sheetKey: 'cart',
    sheetUrl: 'assets/cart.png',
    idPrefix: 'cart',
    hp: 10,
    score: 800,
    remains: 0.35,
    fireScale: 1.1,
  },
} as const satisfies Record<string, SheetMetalSpec>;

export type SheetMetalKind = keyof typeof SPECS;

/** Марка листовой техники на поле. */
export type SheetMetalMark = {
  kind: SheetMetalKind;
  /** Доля поля: 0 слева, 1 справа. */
  x: number;
  /** Подошва: доля опорного поля вниз от горизонта. */
  y: number;
  /** Очки в момент разрушения. Нет — номинал вида. */
  score?: number;
};

export function sheetMetalSpec(kind: SheetMetalKind): SheetMetalSpec {
  return SPECS[kind];
}

export function sheetMetalKinds(
  marks: readonly SheetMetalMark[],
): SheetMetalKind[] {
  const out: SheetMetalKind[] = [];
  const seen = new Set<SheetMetalKind>();
  for (const mark of marks) {
    if (seen.has(mark.kind)) {
      continue;
    }
    seen.add(mark.kind);
    out.push(mark.kind);
  }
  return out;
}
