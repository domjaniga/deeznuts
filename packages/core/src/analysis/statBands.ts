import type { Counter, StatId } from './stats';

/**
 * Typical ranges for a solid 6-max player (percent). They are a rough guide for micro stakes, where
 * opponents are looser than at higher limits; a value outside a band is a prompt to look, not a mistake.
 * This is the one place the numbers live (test ST3).
 */
export const HEALTHY_BANDS: Record<StatId, { min: number; max: number }> = {
  vpip: { min: 22, max: 28 },
  pfr: { min: 17, max: 23 },
  limp: { min: 0, max: 3 },
  threeBet: { min: 6, max: 10 },
  foldTo3Bet: { min: 50, max: 70 },
  cbet: { min: 55, max: 75 },
  wtsd: { min: 25, max: 30 },
  wsd: { min: 50, max: 56 },
};

export const AF_BAND = { min: 2, max: 3.5 };

/** Fewer chances than this and a percentage is mostly noise. */
export const MIN_OPPORTUNITIES = 30;

export const STAT_INFO: Record<StatId, { label: string; help: string }> = {
  vpip: {
    label: 'VPIP',
    help: 'Voluntarily put money in the pot before the flop. High means you play too many hands.',
  },
  pfr: {
    label: 'PFR',
    help: 'Preflop raise. It should be close to your VPIP; a big gap means you call too often instead of raising.',
  },
  limp: {
    label: 'Limp',
    help: 'How often you just call the big blind when nobody has raised. Usually raise or fold instead.',
  },
  threeBet: {
    label: '3-bet',
    help: 'How often you re-raise when facing exactly one raise before the flop.',
  },
  foldTo3Bet: {
    label: 'Fold to 3-bet',
    help: 'After you open and get re-raised, how often you fold. Too high is exploitable, too low means you call a lot out of position.',
  },
  cbet: {
    label: 'C-bet',
    help: 'When you raised before the flop and act first on the flop, how often you bet.',
  },
  wtsd: {
    label: 'WTSD',
    help: 'Went to showdown: of the flops you saw, how often you reached showdown.',
  },
  wsd: {
    label: 'W$SD',
    help: 'Won money at showdown: of the showdowns you reached, how often you won.',
  },
};

export type BandStatus = 'inside' | 'low' | 'high' | 'few';

export function bandStatus(id: StatId, c: Counter): BandStatus {
  if (c.opp < MIN_OPPORTUNITIES) return 'few';
  const v = (c.did / c.opp) * 100;
  const b = HEALTHY_BANDS[id];
  return v < b.min ? 'low' : v > b.max ? 'high' : 'inside';
}

export function afStatus(af: number | undefined, postflopActions: number): BandStatus {
  if (af === undefined || postflopActions < MIN_OPPORTUNITIES) return 'few';
  return af < AF_BAND.min ? 'low' : af > AF_BAND.max ? 'high' : 'inside';
}
