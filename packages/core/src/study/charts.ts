import { allClasses } from './handClass';
import { parseRange } from './handClass';

export type ChartAction = 'raise' | 'limp' | 'fold';
export type Freq = Record<ChartAction, number>;

export interface Chart {
  id: string;
  title: string;
  spot: 'rfi';
  position: string;
  /** Frequencies in percent per hand class; each hand sums to 100. */
  hands: Record<string, Freq>;
}

const ACTIONS: ChartAction[] = ['raise', 'limp', 'fold'];

/** A chart where every hand in the range text raises and every other hand folds. */
export function chartFromRange(meta: Omit<Chart, 'hands'>, range: string): Chart {
  const raise = parseRange(range);
  const hands: Record<string, Freq> = {};
  for (const h of allClasses())
    hands[h] = raise.has(h) ? { raise: 100, limp: 0, fold: 0 } : { raise: 0, limp: 0, fold: 100 };
  return { ...meta, hands };
}

export function validateChart(chart: Chart): string[] {
  const errors: string[] = [];
  const known = new Set(allClasses());
  for (const h of known) if (!(h in chart.hands)) errors.push(`${chart.id}: missing hand ${h}`);
  for (const [h, f] of Object.entries(chart.hands)) {
    if (!known.has(h)) {
      errors.push(`${chart.id}: unknown hand ${h}`);
      continue;
    }
    if (ACTIONS.some((a) => !(f[a] >= 0 && f[a] <= 100)))
      errors.push(`${chart.id}: ${h} has a frequency outside 0-100`);
    else if (Math.abs(ACTIONS.reduce((n, a) => n + f[a], 0) - 100) > 0.001)
      errors.push(`${chart.id}: ${h} frequencies do not add up to 100`);
  }
  return errors;
}

export function lookup(chart: Chart, hand: string): Freq {
  const f = chart.hands[hand];
  if (!f) throw new Error(`${chart.id} has no hand ${hand}`);
  return f;
}

export function bestAction(f: Freq): ChartAction {
  return ACTIONS.reduce((best, a) => (f[a] > f[best] ? a : best), 'fold' as ChartAction);
}

/** Every action the chart uses at all; for a mixed hand more than one is right. */
export const acceptedActions = (f: Freq): ChartAction[] => ACTIONS.filter((a) => f[a] > 0);
