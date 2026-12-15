import type { FieldFacades } from '../gfx/fieldFacades';
import type { SheetMetals } from '../gfx/sheetMetals';
import { type FieldKeepSlot } from './keep';
import { fieldFacadeBreakable, sheetMetalBreakable } from './adapters';
import { asFieldBreakable, type FieldBreakable } from './system';

/** Контроллеры сцены, которые участвуют в реестре полевых ломаемых. */
export type FieldHosts = {
  props: Parameters<typeof asFieldBreakable>[0];
  shorts: Parameters<typeof asFieldBreakable>[0];
  bags: Parameters<typeof asFieldBreakable>[0];
  rails: Parameters<typeof asFieldBreakable>[0];
  barrels: Parameters<typeof asFieldBreakable>[0];
  containers: Parameters<typeof asFieldBreakable>[0];
  cranes: Parameters<typeof asFieldBreakable>[0];
  dockHangars: Parameters<typeof asFieldBreakable>[0];
  boats: Parameters<typeof asFieldBreakable>[0];
  trees: Parameters<typeof asFieldBreakable>[0];
  pickets: Parameters<typeof asFieldBreakable>[0];
  stakes: Parameters<typeof asFieldBreakable>[0];
  fieldFacades: FieldFacades;
  rocks: Parameters<typeof asFieldBreakable>[0];
  ruins: Parameters<typeof asFieldBreakable>[0];
  townSigns: Parameters<typeof asFieldBreakable>[0];
  jets: Parameters<typeof asFieldBreakable>[0];
  sheetMetal: SheetMetals;
};

export type FieldWiring = {
  forShots: FieldBreakable[];
  forCover: FieldBreakable[];
  forStep: FieldBreakable[];
  forLayout: FieldBreakable[];
  forDraw: FieldBreakable[];
  keepSlots: FieldKeepSlot[];
};

/**
 * Порядок вызовов как в Play до реестра: один источник для гранаты,
 * пули, укрытий, раскладки и keep.
 */
export function wireFieldHosts(hosts: FieldHosts): FieldWiring {
  const wrap = asFieldBreakable;
  const facade = fieldFacadeBreakable(hosts.fieldFacades);
  const metal = sheetMetalBreakable(hosts.sheetMetal);
  const forShots = [
    wrap(hosts.props),
    wrap(hosts.shorts),
    wrap(hosts.bags),
    wrap(hosts.rails),
    wrap(hosts.barrels),
    wrap(hosts.containers),
    wrap(hosts.cranes),
    wrap(hosts.dockHangars),
    wrap(hosts.boats),
    wrap(hosts.trees),
    wrap(hosts.pickets),
    wrap(hosts.stakes),
    facade,
    wrap(hosts.rocks),
    wrap(hosts.ruins),
    wrap(hosts.townSigns),
    wrap(hosts.jets),
    metal,
  ];
  const forCover = [
    facade,
    wrap(hosts.trees),
    wrap(hosts.barrels),
    wrap(hosts.containers),
    wrap(hosts.cranes),
    wrap(hosts.dockHangars),
    wrap(hosts.boats),
    wrap(hosts.rocks),
    wrap(hosts.ruins),
    wrap(hosts.townSigns),
    wrap(hosts.jets),
    metal,
    wrap(hosts.props),
    wrap(hosts.shorts),
    wrap(hosts.bags),
    wrap(hosts.rails),
    wrap(hosts.pickets),
    wrap(hosts.stakes),
  ];
  const forStep = [...forShots];
  const forLayout = [
    facade,
    wrap(hosts.rocks),
    wrap(hosts.ruins),
    wrap(hosts.townSigns),
    wrap(hosts.jets),
    metal,
    wrap(hosts.props),
    wrap(hosts.shorts),
    wrap(hosts.bags),
    wrap(hosts.rails),
    wrap(hosts.barrels),
    wrap(hosts.containers),
    wrap(hosts.cranes),
    wrap(hosts.dockHangars),
    wrap(hosts.boats),
    wrap(hosts.trees),
    wrap(hosts.pickets),
    wrap(hosts.stakes),
  ];
  const forDraw = [
    wrap(hosts.props),
    wrap(hosts.rails),
    wrap(hosts.barrels),
    wrap(hosts.containers),
    wrap(hosts.cranes),
    wrap(hosts.dockHangars),
    wrap(hosts.boats),
    wrap(hosts.trees),
    wrap(hosts.pickets),
    wrap(hosts.stakes),
    facade,
    wrap(hosts.ruins),
    wrap(hosts.jets),
    metal,
  ];
  const keepSlots: FieldKeepSlot[] = [
    { key: 'fieldFacades', system: wrap(hosts.fieldFacades) },
    { key: 'rocks', system: wrap(hosts.rocks) },
    { key: 'ruins', system: wrap(hosts.ruins), empty: [] },
    { key: 'townSigns', system: wrap(hosts.townSigns), empty: [] },
    { key: 'jets', system: wrap(hosts.jets), empty: [] },
    { key: 'sheetMetal', system: wrap(hosts.sheetMetal), empty: [] },
    { key: 'trees', system: wrap(hosts.trees) },
    { key: 'barrels', system: wrap(hosts.barrels) },
    { key: 'containers', system: wrap(hosts.containers), empty: [] },
    { key: 'cranes', system: wrap(hosts.cranes), empty: [] },
    { key: 'dockHangars', system: wrap(hosts.dockHangars), empty: [] },
    { key: 'boats', system: wrap(hosts.boats), empty: [] },
    { key: 'props', system: wrap(hosts.props) },
    { key: 'shorts', system: wrap(hosts.shorts) },
    { key: 'bags', system: wrap(hosts.bags) },
    { key: 'rails', system: wrap(hosts.rails) },
    { key: 'pickets', system: wrap(hosts.pickets) },
    { key: 'stakes', system: wrap(hosts.stakes), empty: [] },
  ];
  return { forShots, forCover, forStep, forLayout, forDraw, keepSlots };
}
