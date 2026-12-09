import type { Card } from '../engine/cards';
import { acceptedActions, bestAction, lookup, type Chart, type ChartAction } from './charts';
import { allClasses, cardsForClass } from './handClass';
import { pick, type Rng } from './random';

export interface Question {
  /** "rfi:CO:AKo": also the spaced-repetition card id. */
  id: string;
  chartId: string;
  position: string;
  handClass: string;
  cards: [Card, Card];
  options: ChartAction[];
  accepted: ChartAction[];
  best: ChartAction;
}

const OPTIONS: ChartAction[] = ['raise', 'limp', 'fold'];

export function makeQuestion(chart: Chart, rng: Rng, handClass: string): Question {
  const f = lookup(chart, handClass);
  return {
    id: `${chart.spot}:${chart.position}:${handClass}`,
    chartId: chart.id,
    position: chart.position,
    handClass,
    cards: cardsForClass(handClass, rng),
    options: OPTIONS,
    accepted: acceptedActions(f),
    best: bestAction(f),
  };
}

export function grade(q: Question, answer: ChartAction): { correct: boolean; best: ChartAction } {
  return { correct: q.accepted.includes(answer), best: q.best };
}

/**
 * A session of distinct questions. Hands that are due for review come first; the rest are about half
 * hands to play and half hands to fold, so the answer is not always "fold".
 */
export function makeSession(
  charts: readonly Chart[],
  count: number,
  rng: Rng,
  dueIds: readonly string[],
): Question[] {
  const out: Question[] = [];
  const used = new Set<string>();
  const add = (chart: Chart, cls: string): boolean => {
    const id = `${chart.spot}:${chart.position}:${cls}`;
    if (used.has(id)) return false;
    used.add(id);
    out.push(makeQuestion(chart, rng, cls));
    return true;
  };
  for (const id of dueIds) {
    if (out.length >= count) break;
    const [spot, position, cls] = id.split(':');
    const chart = charts.find((c) => c.spot === spot && c.position === position);
    if (chart && cls && cls in chart.hands) add(chart, cls);
  }
  const classes = allClasses();
  for (let guard = 0; out.length < count && guard < count * 200; guard++) {
    const chart = pick(charts, rng);
    const wantRaise = rng() < 0.5;
    const pool = classes.filter((h) => (bestAction(lookup(chart, h)) === 'raise') === wantRaise);
    add(chart, pick(pool, rng));
  }
  return out;
}
