import type { Stakes } from '../model/types';

/** Every threshold of the leak rules, in big blinds, so a rule means the same at any stakes. */
export interface LeakConfig {
  /** Preflop call of at least this many bb counts as "big". */
  bigCallBB: number;
  /** Hands that may call a big bet or get it in after a 4-bet. */
  strictRange: string[];
  /** A 3-bet or 4-bet smaller than this multiple of the bet it faces is flagged. */
  minRaiseRatio: number;
  /** Folding when the pot offers more than this many to 1. */
  foldOddsRatio: number;
  /** Pots of at least this many bb are always worth a look. */
  bigPotBB: number;
}

export const DEFAULT_LEAK_CONFIG: LeakConfig = {
  bigCallBB: 40,
  strictRange: ['AA', 'KK', 'QQ', 'AKs', 'AKo'],
  minRaiseRatio: 2.5,
  foldOddsRatio: 8,
  bigPotBB: 50,
};

export type ConfigOverrides = Record<string, Partial<LeakConfig>>;

export const stakesKey = (s: Stakes): string => `${s.sb}/${s.bb}`;

/** Defaults, then the global changes, then the changes for this stake only. */
export function resolveConfig(
  global: Partial<LeakConfig>,
  perStakes: ConfigOverrides,
  stakes: Stakes,
): LeakConfig {
  return { ...DEFAULT_LEAK_CONFIG, ...global, ...perStakes[stakesKey(stakes)] };
}
