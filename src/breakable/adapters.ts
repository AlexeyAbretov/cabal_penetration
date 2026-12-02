import type { FieldFacades } from '../gfx/fieldFacades';
import type { SheetMetals } from '../gfx/sheetMetals';
import { asFieldBreakable, type FieldBreakable } from './system';

export function fieldFacadeBreakable(host: FieldFacades): FieldBreakable {
  return asFieldBreakable(host);
}

/** Листовая техника: один контроллер, виды по `kind` в марке. */
export function sheetMetalBreakable(host: SheetMetals): FieldBreakable {
  return asFieldBreakable(host);
}
