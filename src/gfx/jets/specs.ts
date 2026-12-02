import { jet as jetStats, transport } from '../../constants';
import type { JetKind } from '../../types/index';

export type JetPlaneSpec = {
  hp: number;
  score: number;
};

const SPECS = {
  jet: {
    hp: jetStats.hp,
    score: jetStats.score,
  },
  transport: {
    hp: transport.hp,
    score: transport.score,
  },
} as const satisfies Record<JetKind, JetPlaneSpec>;

export function jetPlaneSpec(kind: JetKind | undefined): JetPlaneSpec {
  if (kind === 'transport') {
    return SPECS.transport;
  }
  return SPECS.jet;
}
