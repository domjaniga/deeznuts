import type { BandStatus } from './statBands';
import type { StatId } from './stats';

/** One thing worth working on today. */
export interface PlanItem {
  kind: 'leak' | 'stat';
  /** A rule id (L2) or a stat id (vpip). */
  id: string;
  title: string;
  /** The numbers behind it, in plain words. */
  evidence: string;
  /** What to do differently. */
  tip: string;
  /** Used only for ordering. */
  score: number;
}

export interface GamePlan {
  hands: number;
  items: PlanItem[];
  reminders: string[];
  /** Set when there are too few hands to trust the numbers. */
  caution?: string;
}

export interface GamePlanInput {
  hands: number;
  mode: 'cash' | 'tournament';
  rules: readonly { id: string; title: string; severity: 1 | 2 | 3 }[];
  leaks: Record<string, { flags: number; per100: number }>;
  stats: readonly { id: StatId; value?: number; status: BandStatus; opp: number }[];
}

const MIN_FLAGS = 3;
const MIN_CHANCES = 30;
const MAX_ITEMS = 3;
/** Informational flags, not mistakes: never a priority. */
const NOT_A_LEAK = new Set(['L10']);

const LEAK_TIPS: Record<string, string> = {
  L1: 'Before calling a big raise, ask what hands you are beating. If the honest answer is "only a bluff", fold, or raise if you want the pot.',
  L2: 'Money in against a 4-bet or 5-bet is almost always QQ+ or AK. Without that, fold and wait for a better spot.',
  L3: 'On the river with no pair you only win against a bluff. Fold unless the price is tiny or you have a specific bluff-catching reason.',
  L4: 'Ace-high and gutshots rarely win a raised pot. Fold, or take the aggressive line and raise instead of calling.',
  L5: 'After a call, a second barrel with nothing needs a plan: a good draw, a scary card or a read. Without one, check and give up.',
  L6: 'Open-limping gives away the initiative. Raise or fold your first-in hands.',
  L7: 'A 3-bet or 4-bet that is too small gets called by worse and costs you the fold equity. Use roughly 3x in position and 4x out of it.',
  L8: 'You folded when the price was very good. Count the pot odds first; with this price you only need a small chance to win.',
  L9: 'Leading into the preflop raiser as the caller is rarely right. Check to them and let them c-bet.',
};

type Dir = 'high' | 'low';
const STAT_TIPS: Partial<Record<StatId, Record<Dir, string>>> = {
  vpip: {
    high: 'You play too many hands. Cut the weakest hands from early positions and the blinds.',
    low: 'You fold too much. Open a few more hands from the button and cutoff.',
  },
  pfr: {
    high: 'You raise more than most solid players. Check you are not raising hands that hate being 3-bet.',
    low: 'You call or limp where you should raise. When you play a hand, usually raise it.',
  },
  limp: {
    high: 'Stop limping first in. Raise or fold.',
    low: 'Nothing to fix here.',
  },
  threeBet: {
    high: 'You 3-bet a lot. Keep it for strong hands and good bluffs with an ace or suited connector.',
    low: 'You almost never 3-bet. Add a few value hands and some suited aces against late-position opens.',
  },
  foldTo3Bet: {
    high: 'You fold to 3-bets too often and get exploited. Defend more of your good hands, and 4-bet a few bluffs.',
    low: 'You call or 4-bet too many 3-bets. Fold the weaker hands that open the door to a big pot out of position.',
  },
  cbet: {
    high: 'You c-bet nearly every flop. Check back some boards that miss your range or where you have nothing.',
    low: 'You give up on too many flops. Bet more often on dry boards after raising.',
  },
  wtsd: {
    high: 'You go to showdown too often. Fold more marginal hands on the river.',
    low: 'You fold too much before showdown. Call down a little more with medium-strength hands.',
  },
  wsd: {
    high: 'You win a lot at showdown, which can mean you fold too many good hands. Make a few more thin calls.',
    low: 'You lose too often at showdown. Call down with stronger hands and bluff-catch less.',
  },
};

const STAT_NAME: Record<StatId, string> = {
  vpip: 'VPIP',
  pfr: 'PFR',
  limp: 'Open-limp rate',
  threeBet: '3-bet',
  foldTo3Bet: 'Fold to 3-bet',
  cbet: 'C-bet',
  wtsd: 'Went to showdown',
  wsd: 'Won at showdown',
};

const REMINDERS = {
  cash: [
    'Pick one fix from the list and work only on that for this session.',
    'Decide your stop-loss before you sit down, and leave when you reach it.',
    'If you notice tilt after a bad beat, take a minute before the next hand.',
  ],
  tournament: [
    'Pick one fix from the list and work only on that for this tournament.',
    'Know your stack in big blinds before every decision. Under about 12 big blinds, think shove or fold.',
    'Near the bubble and at pay jumps, survival matters more than chips: call tighter, but keep shoving.',
    'If you notice tilt after a bad beat, take a minute before the next hand.',
  ],
};

/**
 * Turns leak flags and stat bands into the few things worth working on before the next session.
 * Pure and rule-based: leaks score as rate per 100 hands times the rule's severity; an out-of-band
 * stat scores by how far outside the typical range it is.
 */
export function buildGamePlan(input: GamePlanInput): GamePlan {
  const items: PlanItem[] = [];
  for (const r of input.rules) {
    const l = input.leaks[r.id];
    if (!l || l.flags < MIN_FLAGS || NOT_A_LEAK.has(r.id)) continue;
    items.push({
      kind: 'leak',
      id: r.id,
      title: r.title,
      evidence: `${l.flags} times in ${input.hands} hands (${l.per100.toFixed(1)} per 100).`,
      tip:
        LEAK_TIPS[r.id] ?? 'Open the flagged hands from the study queue and look for the pattern.',
      score: l.per100 * r.severity,
    });
  }
  for (const s of input.stats) {
    if (s.opp < MIN_CHANCES || s.value === undefined || (s.status !== 'high' && s.status !== 'low'))
      continue;
    const tip = STAT_TIPS[s.id]?.[s.status];
    if (!tip) continue;
    items.push({
      kind: 'stat',
      id: s.id,
      title: `${STAT_NAME[s.id]} is ${s.status === 'high' ? 'high' : 'low'}`,
      evidence: `${s.value.toFixed(1)}% over ${s.opp} chances, outside the typical range.`,
      tip,
      // A stat is a pattern, not a proven loss, so it ranks below an equally frequent leak.
      score: 1,
    });
  }
  items.sort((a, b) => b.score - a.score);
  const plan: GamePlan = {
    hands: input.hands,
    items: input.hands === 0 ? [] : items.slice(0, MAX_ITEMS),
    reminders: input.hands === 0 ? [] : REMINDERS[input.mode],
  };
  if (input.hands > 0 && input.hands < 100)
    plan.caution = `Only ${input.hands} hands so far, so treat these as hints, not facts.`;
  return plan;
}
