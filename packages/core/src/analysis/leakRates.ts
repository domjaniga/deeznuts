import { weekStart } from './stats';

/** One session: its start time and, per hand the hero played, the ids of the rules that flagged it. */
export interface LeakSession {
  start: string;
  hands: readonly (readonly string[])[];
}

export interface LeakRate {
  flags: number;
  per100: number;
}

export interface LeakWeek {
  week: string;
  hands: number;
  /** Flags per 100 hands, by rule id. */
  rates: Record<string, number>;
}

export interface LeakRates {
  hands: number;
  overall: Record<string, LeakRate>;
  weeks: LeakWeek[];
}

const per100 = (flags: number, hands: number): number => (hands === 0 ? 0 : (flags / hands) * 100);

/**
 * Leak rates: flags of a rule divided by hands, times 100, overall and per week (a session belongs
 * to the week it started). `ruleIds` lists rules to show even when they never fired.
 */
export function leakRates(
  sessions: readonly LeakSession[],
  ruleIds: readonly string[] = [],
): LeakRates {
  const ids = new Set(ruleIds);
  const weekHands = new Map<string, number>();
  const weekFlags = new Map<string, Map<string, number>>();
  const total = new Map<string, number>();
  let hands = 0;
  for (const s of sessions) {
    const w = weekStart(s.start);
    const wf = weekFlags.get(w) ?? new Map<string, number>();
    weekFlags.set(w, wf);
    weekHands.set(w, (weekHands.get(w) ?? 0) + s.hands.length);
    hands += s.hands.length;
    for (const hand of s.hands)
      for (const id of hand) {
        ids.add(id);
        wf.set(id, (wf.get(id) ?? 0) + 1);
        total.set(id, (total.get(id) ?? 0) + 1);
      }
  }
  const overall: Record<string, LeakRate> = {};
  for (const id of ids) {
    const flags = total.get(id) ?? 0;
    overall[id] = { flags, per100: per100(flags, hands) };
  }
  const weeks = [...weekHands]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, n]) => ({
      week,
      hands: n,
      rates: Object.fromEntries(
        [...ids].map((id) => [id, per100(weekFlags.get(week)?.get(id) ?? 0, n)]),
      ),
    }));
  return { hands, overall, weeks };
}
